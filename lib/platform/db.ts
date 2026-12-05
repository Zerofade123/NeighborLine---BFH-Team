// Database access for Ayllo. The interface mirrors the small subset of Cloudflare D1 the
// application code was written against, so call sites only changed their SQL dialect.
//
//   const row = await getDb().prepare("SELECT * FROM listings WHERE id=?").bind(id).first();
//
// SQL is Postgres with `?` placeholders (rewritten to $1..$n). `batch` runs every statement
// in one transaction and reports the affected row count of each one.
//
// Drivers:
//   DATABASE_URL set      -> `postgres` (Supabase transaction pooler, no prepared statements)
//   DATABASE_URL not set  -> PGlite in AYLLO_DATA_DIR or .data/pglite, local development and tests only
import { env, isProduction, type Env } from "./env.ts";

export interface Statement {
  bind(...args: unknown[]): Statement;
  first<T = Record<string, any>>(): Promise<T | null>;
  all<T = Record<string, any>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface Db {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<{ meta: { changes: number } }[]>;
}

export type QueryResult = { rows: Record<string, unknown>[]; changes: number };
export type Query = (sql: string, params: unknown[]) => Promise<QueryResult>;
/** What a database driver has to provide. `transaction` commits when `run` resolves and rolls back when it throws. */
export interface Driver {
  query: Query;
  transaction<T>(run: (query: Query) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/**
 * Rewrites `?` placeholders to `$1..$n`. Question marks inside string literals, quoted
 * identifiers, comments and dollar-quoted bodies are left alone.
 */
export function rewritePlaceholders(sql: string): string {
  let out = "", index = 0, i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i];
    if (c === "'" || c === '"') {
      // A doubled quote inside the literal is an escaped quote, not the end.
      let j = i + 1;
      while (j < n) {
        if (sql[j] === c) { if (sql[j + 1] === c) { j += 2; continue; } break; }
        j++;
      }
      out += sql.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === "-" && sql[i + 1] === "-") {
      let j = sql.indexOf("\n", i); if (j === -1) j = n;
      out += sql.slice(i, j); i = j; continue;
    }
    if (c === "/" && sql[i + 1] === "*") {
      let j = sql.indexOf("*/", i + 2); j = j === -1 ? n : j + 2;
      out += sql.slice(i, j); i = j; continue;
    }
    if (c === "$") {
      const tag = /^\$[A-Za-z_]*\$/.exec(sql.slice(i, i + 64));
      if (tag) {
        let j = sql.indexOf(tag[0], i + tag[0].length); j = j === -1 ? n : j + tag[0].length;
        out += sql.slice(i, j); i = j; continue;
      }
    }
    if (c === "?") { out += "$" + ++index; i++; continue; }
    out += c; i++;
  }
  return out;
}

// bigint columns (timestamps, count(*)) are plain JS numbers everywhere in the app.
function plain(value: unknown): unknown { return typeof value === "bigint" ? Number(value) : value; }
function plainRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  for (const row of rows) for (const key in row) if (typeof row[key] === "bigint") row[key] = plain(row[key]);
  return rows;
}
const clean = (params: unknown[]) => params.map(p => p === undefined ? null : typeof p === "boolean" ? Number(p) : p);

class BoundStatement implements Statement {
  source: () => Promise<Driver>; sql: string; params: unknown[];
  constructor(source: () => Promise<Driver>, sql: string, params: unknown[] = []) { this.source = source; this.sql = sql; this.params = params; }
  bind(...args: unknown[]): Statement { return new BoundStatement(this.source, this.sql, clean(args)); }
  async execute(): Promise<QueryResult> { return (await this.source()).query(this.sql, this.params); }
  async first<T = Record<string, any>>(): Promise<T | null> { return ((await this.execute()).rows[0] as T | undefined) ?? null; }
  async all<T = Record<string, any>>(): Promise<{ results: T[] }> { return { results: (await this.execute()).rows as T[] }; }
  async run(): Promise<{ meta: { changes: number } }> { return { meta: { changes: (await this.execute()).changes } }; }
}

// Postgres can abort one of two transactions that lock the same rows in a different order
// (40P01) or that conflict under a stricter isolation level (40001). Both are safe to replay.
const retryable = (error: unknown) => ["40P01", "40001"].includes(String((error as { code?: unknown } | null)?.code));

/** Wraps a driver, or a function that connects on first use, in the application-facing interface. */
export function createDb(driver: Driver | (() => Promise<Driver>)): Db {
  const source = typeof driver === "function" ? driver : async () => driver;
  return {
    prepare(sql: string): Statement { return new BoundStatement(source, rewritePlaceholders(sql)); },
    async batch(statements: Statement[]): Promise<{ meta: { changes: number } }[]> {
      if (!statements.length) return [];
      for (const statement of statements) if (!(statement instanceof BoundStatement)) throw new Error("batch() only accepts statements prepared by this database.");
      const list = statements as BoundStatement[], active = await source();
      for (let attempt = 0; ; attempt++) {
        try {
          return await active.transaction(async query => {
            const results: { meta: { changes: number } }[] = [];
            for (const statement of list) results.push({ meta: { changes: (await query(statement.sql, statement.params)).changes } });
            return results;
          });
        } catch (error) {
          if (attempt >= 3 || !retryable(error)) throw error;
          await new Promise(resolve => setTimeout(resolve, 20 + Math.random() * 60 * (attempt + 1)));
        }
      }
    },
  };
}

/**
 * PGlite: Postgres compiled to WebAssembly, in this process. One connection, so statements and
 * transactions run one after another. `dataDir` undefined keeps everything in memory (tests).
 * Applies every file of `migrationsDir` once, in name order.
 */
export async function pgliteDriver(options: { dataDir?: string; migrationsDir?: string } = {}): Promise<Driver> {
  const [{ PGlite }, fs, path] = await Promise.all([import("@electric-sql/pglite"), import("node:fs/promises"), import("node:path")]);
  if (options.dataDir) await fs.mkdir(path.dirname(path.resolve(options.dataDir)), { recursive: true });
  const pg = options.dataDir ? new PGlite(path.resolve(options.dataDir)) : new PGlite();
  await pg.waitReady;
  const migrationsDir = path.resolve(options.migrationsDir || "supabase/migrations");
  await pg.exec("CREATE TABLE IF NOT EXISTS _ayllo_migrations (name text PRIMARY KEY, applied_at bigint NOT NULL)");
  const applied = new Set((await pg.query<{ name: string }>("SELECT name FROM _ayllo_migrations")).rows.map(row => row.name));
  for (const name of (await fs.readdir(migrationsDir)).filter(file => file.endsWith(".sql")).sort()) {
    if (applied.has(name)) continue;
    const sql = await fs.readFile(path.join(migrationsDir, name), "utf8");
    await pg.transaction(async tx => {
      await tx.exec(sql);
      await tx.query("INSERT INTO _ayllo_migrations(name,applied_at) VALUES($1,$2)", [name, Date.now()]);
    });
  }
  const result = (value: { rows: unknown[]; affectedRows?: number }): QueryResult => ({ rows: plainRows(value.rows as Record<string, unknown>[]), changes: value.affectedRows ?? 0 });
  return {
    async query(sql, params) { return result(await pg.query(sql, params as any[])); },
    async transaction(run) { return await pg.transaction(tx => run(async (sql, params) => result(await tx.query(sql, params as any[])))) as Awaited<ReturnType<typeof run>>; },
    async close() { if (!pg.closed) await pg.close(); },
  };
}

/** Supabase Postgres through the transaction pooler (port 6543): no named prepared statements. */
export async function postgresDriver(url: string): Promise<Driver> {
  const postgres = (await import("postgres")).default;
  const sql = postgres(url, {
    prepare: false,
    max: 5,
    // Older Supavisor versions stall on pipelined queries in transaction mode.
    max_pipeline: 1,
    idle_timeout: 20,
    connect_timeout: 10,
    query_timeout: 20,
    onnotice: false,
    connection: { application_name: "ayllo" },
    // int8 (timestamps in milliseconds, count(*)) fits a JS number for every value Ayllo stores.
    types: { bigint: { to: 20, from: [20], parse: (value: string) => Number(value), serialize: (value: unknown) => String(value) } },
  });
  const result = (rows: any): QueryResult => ({ rows: plainRows(Array.from(rows) as Record<string, unknown>[]), changes: rows.count ?? 0 });
  return {
    async query(text, params) { return result(await sql.unsafe(text, params as any[])); },
    async transaction(run) { return await sql.begin(tx => run(async (text, params) => result(await tx.unsafe(text, params as any[])))) as Awaited<ReturnType<typeof run>>; },
    async close() { await sql.end({ timeout: 5 }); },
  };
}

export type DatabaseMode = "postgres" | "pglite" | "unavailable";
/** Which driver this environment gets. PGlite is refused on Vercel and in production. */
export function databaseMode(e: Env = env): DatabaseMode {
  if (e.DATABASE_URL) return "postgres";
  return isProduction(e) ? "unavailable" : "pglite";
}

type Shared = { db?: Db; driver?: Promise<Driver> };
// One connection pool (or one PGlite instance) per process, including across dev-server reloads.
const shared: Shared = ((globalThis as any).__aylloPlatformDb ||= {});

/** The application database. Connects on first use; throws on use when no database is configured. */
export function getDb(): Db {
  shared.db ||= createDb(() => {
    if (!shared.driver) {
      const mode = databaseMode();
      const connecting = mode === "postgres" ? postgresDriver(env.DATABASE_URL!)
        : mode === "pglite" ? pgliteDriver({ dataDir: env.AYLLO_DATA_DIR || ".data/pglite" })
        : Promise.reject(new Error("DATABASE_URL is not set. The local PGlite database is for development and tests only."));
      // A failed start (for example a wrong connection string) is retried by the next request.
      connecting.catch(() => { if (shared.driver === connecting) shared.driver = undefined; });
      shared.driver = connecting;
    }
    return shared.driver;
  });
  return shared.db;
}

/** A fresh in-memory database with the migrations applied. For tests. */
export async function createTestDb(migrationsDir?: string): Promise<Db & { close(): Promise<void> }> {
  const driver = await pgliteDriver({ migrationsDir });
  return Object.assign(createDb(driver), { close: () => driver.close() });
}
