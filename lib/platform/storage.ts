// Photo storage. Keys look like "photos/<uuid>.jpg" and photos are always served by
// GET /api/photos/<uuid>.jpg, so the URLs saved with listings never depend on where the bytes live.
//
//   SUPABASE_SECRET_KEY set      -> Supabase Storage, private bucket "photos"
//   SUPABASE_SECRET_KEY not set  -> the photo_blobs table (bytea) in the application database
import { env, type Env } from "./env.ts";
import { getDb, type Db } from "./db.ts";

export type StoredObject = { bytes: Uint8Array; contentType: string };
export interface ObjectStore {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  remove(key: string): Promise<void>;
}

export const PHOTO_BUCKET = "photos";

/** Stores objects in the photo_blobs table. */
export function databaseStore(db: Db): ObjectStore {
  return {
    async put(key, bytes, contentType) {
      await db.prepare("INSERT INTO photo_blobs(key,content_type,bytes,created_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET content_type=excluded.content_type,bytes=excluded.bytes,created_at=excluded.created_at")
        .bind(key, contentType, bytes, Date.now()).run();
    },
    async get(key) {
      const row = await db.prepare("SELECT content_type,bytes FROM photo_blobs WHERE key=?").bind(key).first<{ content_type: string; bytes: Uint8Array }>();
      return row ? { bytes: new Uint8Array(row.bytes), contentType: row.content_type } : null;
    },
    async remove(key) { await db.prepare("DELETE FROM photo_blobs WHERE key=?").bind(key).run(); },
  };
}

// The part of the Supabase client this module uses. Tests pass a fake.
type StorageFailure = { message?: string; status?: number; statusCode?: string | number } | null;
export interface StorageClient {
  storage: {
    createBucket(id: string, options: { public: boolean }): Promise<{ error: StorageFailure }>;
    from(bucket: string): {
      upload(path: string, body: Uint8Array, options: { contentType: string; upsert: boolean }): Promise<{ error: StorageFailure }>;
      download(path: string): Promise<{ data: Blob | null; error: StorageFailure }>;
      remove(paths: string[]): Promise<{ error: StorageFailure }>;
    };
  };
}
const missing = (error: StorageFailure) => !!error && (error.status === 404 || String(error.statusCode) === "404" || /not.?found/i.test(error.message || ""));

/** Stores objects in a private Supabase Storage bucket. The bucket is created on the first upload if it is missing. */
export function supabaseStore(client: StorageClient, bucket = PHOTO_BUCKET): ObjectStore {
  const files = () => client.storage.from(bucket);
  return {
    async put(key, bytes, contentType) {
      let { error } = await files().upload(key, bytes, { contentType, upsert: true });
      if (missing(error)) {
        await client.storage.createBucket(bucket, { public: false });
        ({ error } = await files().upload(key, bytes, { contentType, upsert: true }));
      }
      if (error) throw new Error("Photo storage did not accept the upload.");
    },
    async get(key) {
      const { data, error } = await files().download(key);
      if (error || !data) {
        if (!error || missing(error)) return null;
        throw new Error("Photo storage could not be read.");
      }
      return { bytes: new Uint8Array(await data.arrayBuffer()), contentType: data.type || "application/octet-stream" };
    },
    async remove(key) {
      const { error } = await files().remove([key]);
      if (error && !missing(error)) throw new Error("Photo storage could not remove the file.");
    },
  };
}

export function storageMode(e: Env = env): "supabase" | "database" {
  return e.SUPABASE_SECRET_KEY && e.NEXT_PUBLIC_SUPABASE_URL ? "supabase" : "database";
}

let active: Promise<ObjectStore> | undefined;
/** The store this deployment is configured for. */
export function getStorage(): Promise<ObjectStore> {
  active ||= (async () => {
    if (storageMode() === "database") return databaseStore(getDb());
    const { createClient } = await import("@supabase/supabase-js");
    // Server-only client: the secret key never reaches the browser and no session is kept.
    const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    return supabaseStore(client as unknown as StorageClient);
  })();
  return active;
}

export async function put(key: string, bytes: Uint8Array, contentType: string): Promise<void> { return (await getStorage()).put(key, bytes, contentType); }
export async function get(key: string): Promise<StoredObject | null> { return (await getStorage()).get(key); }
export async function remove(key: string): Promise<void> { return (await getStorage()).remove(key); }
