// Platform layer: database adapter, development sign-in guard, photo storage and the auth
// endpoints. Supabase is always a fake here: no network, no real account, no email.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createDb, createTestDb, databaseMode, rewritePlaceholders, type Driver, type Query } from "../lib/platform/db.ts";
import { appOrigin, isProduction } from "../lib/platform/env.ts";
import { requestOrigin, sameOrigin } from "../lib/platform/origin.ts";
import { databaseStore, storageMode, supabaseStore, type StorageClient } from "../lib/platform/storage.ts";
import { authApi, authFailure, confirmEmail, devAuthEnabled, devUserFromCookie, devUserFromHeaders, safeNextPath, userFromClaims, type AuthClient } from "../lib/platform/auth.ts";

// ---------------------------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------------------------
test("placeholders become $1..$n, except inside strings, identifiers, comments and dollar quotes", () => {
  assert.equal(rewritePlaceholders("SELECT * FROM t WHERE a=? AND b=?"), "SELECT * FROM t WHERE a=$1 AND b=$2");
  assert.equal(rewritePlaceholders("SELECT '?' AS q, 'it''s ?' AS r, \"odd?\" FROM t WHERE a=?"), "SELECT '?' AS q, 'it''s ?' AS r, \"odd?\" FROM t WHERE a=$1");
  assert.equal(rewritePlaceholders("SELECT 1 -- why?\nWHERE a=? /* really? */ AND b=?"), "SELECT 1 -- why?\nWHERE a=$1 /* really? */ AND b=$2");
  assert.equal(rewritePlaceholders("DO $$ begin perform '?'; end $$; SELECT ?"), "DO $$ begin perform '?'; end $$; SELECT $1");
  assert.equal(rewritePlaceholders("SELECT $tag$ ? $tag$, ?::text IS NULL"), "SELECT $tag$ ? $tag$, $1::text IS NULL");
  const twelve = rewritePlaceholders("VALUES(" + Array(12).fill("?").join(",") + ")");
  assert.ok(twelve.endsWith("$10,$11,$12)"));
  assert.equal(rewritePlaceholders("SELECT 1"), "SELECT 1");
});

test("the migration applies to PGlite, and rows come back as plain numbers and null-safe values", async () => {
  const db = await createTestDb();
  const tables = await db.prepare("SELECT tablename,rowsecurity FROM pg_tables WHERE schemaname='public' AND tablename NOT LIKE '\\_%' ORDER BY tablename").all<{ tablename: string; rowsecurity: boolean }>();
  assert.deepEqual(tables.results.map(t => t.tablename), ["ai_usage", "call_attempts", "call_jobs", "listings", "need_matches", "needs", "phone_profiles", "photo_blobs", "pledges", "profiles", "reports", "requests", "user_blocks"]);
  assert.ok(tables.results.every(t => t.rowsecurity === true), "Row level security is on for every table");
  const policies = await db.prepare("SELECT count(*) AS count FROM pg_policies WHERE schemaname='public'").first<{ count: number }>();
  assert.strictEqual(policies!.count, 0, "count(*) is a JS number, and there is no policy");
  const now = Date.now();
  const insert = await db.prepare("INSERT INTO profiles(user_id,area,radius_miles,updated_at) VALUES(?,?,?,?)").bind("u1", "Harlem", 3, now).run();
  assert.equal(insert.meta.changes, 1);
  const row = await db.prepare("SELECT * FROM profiles WHERE user_id=?").bind("u1").first<any>();
  assert.strictEqual(row.updated_at, now, "bigint milliseconds are JS numbers");
  assert.strictEqual(row.radius_miles, 3);
  assert.equal(await db.prepare("SELECT * FROM profiles WHERE user_id=?").bind("nobody").first(), null);
  assert.equal((await db.prepare("UPDATE profiles SET area=? WHERE user_id=?").bind("Astoria", "nobody").run()).meta.changes, 0);
  assert.equal((await db.prepare("SELECT 1 AS one WHERE ?::text IS NULL").bind(null).all()).results.length, 1);
  assert.equal((await db.prepare("SELECT 1 AS one WHERE ?::text IS NOT DISTINCT FROM ?").bind(undefined, null).all()).results.length, 1, "undefined is sent as NULL");
  await assert.rejects(db.prepare("INSERT INTO listings(id,owner_id,name,title,description,category,kind,condition,area,pickup,status,created_at,updated_at) VALUES('x','o','n','t','d','c','offer','Good','a','p','sold',1,1)").run(), "The status check constraint is enforced");
  await db.close();
});

test("batch is one transaction: per-statement counts on success, nothing kept on failure", async () => {
  const db = await createTestDb();
  const profile = (id: string) => db.prepare("INSERT INTO profiles(user_id,area,radius_miles,updated_at) VALUES(?,?,0,1)").bind(id, "Harlem");
  const counts = await db.batch([
    profile("a"), profile("b"),
    db.prepare("UPDATE profiles SET radius_miles=5 WHERE user_id IN (?,?)").bind("a", "b"),
    db.prepare("UPDATE profiles SET radius_miles=9 WHERE user_id=?").bind("missing"),
    db.prepare("INSERT INTO profiles(user_id,area,radius_miles,updated_at) VALUES(?,?,0,1) ON CONFLICT DO NOTHING").bind("a", "Harlem"),
  ]);
  assert.deepEqual(counts.map(c => c.meta.changes), [1, 1, 2, 0, 0]);
  // A later statement sees the earlier ones; a failure undoes all of them.
  await assert.rejects(db.batch([
    profile("c"),
    db.prepare("UPDATE profiles SET radius_miles=1 WHERE user_id=?").bind("a"),
    profile("a"), // duplicate key
  ]));
  assert.equal(await db.prepare("SELECT 1 FROM profiles WHERE user_id='c'").first(), null, "The insert before the failure was rolled back");
  assert.equal((await db.prepare("SELECT radius_miles FROM profiles WHERE user_id='a'").first<any>()).radius_miles, 5, "The update before the failure was rolled back");
  assert.deepEqual(await db.batch([]), []);
  // Concurrent batches never interleave: each claims the row only if still unclaimed.
  const claims = await Promise.all(["x", "y", "z"].map(who => db.batch([
    db.prepare("UPDATE profiles SET area=? WHERE user_id='b' AND area='Harlem'").bind(who),
    db.prepare("UPDATE profiles SET radius_miles=radius_miles+1 WHERE user_id='b' AND area=?").bind(who),
  ])));
  assert.deepEqual(claims.map(c => c[0].meta.changes).sort(), [0, 0, 1]);
  assert.equal((await db.prepare("SELECT radius_miles FROM profiles WHERE user_id='b'").first<any>()).radius_miles, 6);
  await db.close();
});

test("a batch that loses a deadlock is replayed; other errors are not", async () => {
  let attempts = 0;
  const driver = (failures: number, code: string): Driver => ({
    query: (async () => ({ rows: [], changes: 1 })) as Query,
    async transaction(run) { attempts++; if (attempts <= failures) throw Object.assign(new Error("aborted"), { code }); return run(async () => ({ rows: [], changes: 1 })); },
    async close() {},
  });
  let db = createDb(driver(2, "40P01"));
  assert.deepEqual(await db.batch([db.prepare("UPDATE t SET a=?").bind(1)]), [{ meta: { changes: 1 } }]);
  assert.equal(attempts, 3);
  attempts = 0; db = createDb(driver(1, "23505"));
  await assert.rejects(db.batch([db.prepare("UPDATE t SET a=?").bind(1)]));
  assert.equal(attempts, 1);
  attempts = 0; db = createDb(driver(99, "40001"));
  await assert.rejects(db.batch([db.prepare("UPDATE t SET a=?").bind(1)]));
  assert.equal(attempts, 4, "It gives up after three replays");
});

test("the daily AI allowance statement stops at ten in Postgres", async () => {
  // The statement is read from the source so this test always checks what the app really runs.
  const source = readFileSync("lib/community/api.ts", "utf8");
  const statement = [...source.matchAll(/"(INSERT INTO ai_usage[^"]+)"/g)].map(match=>match[1]).find(sql=>sql.includes('count<10'));
  assert.ok(statement, "The allowance statement was found in lib/community/api.ts");
  const db = await createTestDb(), changes: number[] = [];
  for (let n = 0; n < 12; n++) changes.push((await db.prepare(statement!).bind("u:1", "u", 1).run()).meta.changes);
  assert.deepEqual(changes, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0]);
  assert.equal((await db.prepare("SELECT count FROM ai_usage WHERE id='u:1'").first<any>()).count, 10);
  await db.close();
});

test("the local database and development sign-in are refused on Vercel and in production", () => {
  assert.equal(databaseMode({}), "pglite");
  assert.equal(databaseMode({ NODE_ENV: "development" }), "pglite");
  assert.equal(databaseMode({ NODE_ENV: "production" }), "unavailable");
  assert.equal(databaseMode({ VERCEL: "1" }), "unavailable");
  assert.equal(databaseMode({ VERCEL: "1", NODE_ENV: "production", DATABASE_URL: "postgres://example.invalid/db" }), "postgres");
  assert.equal(isProduction({ VERCEL: "1", NODE_ENV: "development" }), true, "A Vercel preview is production too");

  assert.equal(devAuthEnabled({ AYLLO_DEV_AUTH: "true" }), true);
  assert.equal(devAuthEnabled({ AYLLO_DEV_AUTH: "true", NODE_ENV: "test" }), true);
  assert.equal(devAuthEnabled({}), false, "Off unless asked for");
  assert.equal(devAuthEnabled({ AYLLO_DEV_AUTH: "1" }), false);
  assert.equal(devAuthEnabled({ AYLLO_DEV_AUTH: "true", NODE_ENV: "production" }), false);
  assert.equal(devAuthEnabled({ AYLLO_DEV_AUTH: "true", VERCEL: "1" }), false);
  assert.equal(devAuthEnabled({ AYLLO_DEV_AUTH: "true", VERCEL: "1", NODE_ENV: "development" }), false);

  const headers = new Headers({ "x-dev-user-id": "maya", "x-dev-user-email": "maya@dev.ayllo.test", "x-dev-user-name": encodeURIComponent("Maya Ñ") });
  assert.deepEqual(devUserFromHeaders(headers, { AYLLO_DEV_AUTH: "true" }), { userId: "maya", email: "maya@dev.ayllo.test", fullName: "Maya Ñ", displayName: "Maya Ñ" });
  assert.equal(devUserFromHeaders(headers, { AYLLO_DEV_AUTH: "true", NODE_ENV: "production" }), null);
  assert.equal(devUserFromHeaders(headers, { AYLLO_DEV_AUTH: "true", VERCEL: "1" }), null);
  assert.equal(devUserFromHeaders(headers, {}), null);
  assert.equal(devUserFromHeaders(new Headers(), { AYLLO_DEV_AUTH: "true" }), null);
  assert.equal(devUserFromHeaders(new Headers({ "x-dev-user-id": "owner" }), { AYLLO_DEV_AUTH: "true" })?.displayName, "owner");
  const cookie = encodeURIComponent(JSON.stringify({ id: "demo-maya", email: "maya@demo.ayllo.test", name: "Maya" }));
  assert.equal(devUserFromCookie(cookie, { AYLLO_DEV_AUTH: "true" })?.userId, "demo-maya");
  assert.equal(devUserFromCookie(cookie, { AYLLO_DEV_AUTH: "true", VERCEL: "1" }), null);
  assert.equal(devUserFromCookie("not json", { AYLLO_DEV_AUTH: "true" }), null);
});

test("requests are tied to the host the browser used, also behind a proxy", () => {
  const request = (headers: Record<string, string>) => new Request("http://localhost:3000/api/listings", { method: "POST", headers });
  assert.equal(sameOrigin(request({ origin: "http://localhost:3000" })), true);
  assert.equal(sameOrigin(request({})), false, "A missing Origin is refused");
  assert.equal(sameOrigin(request({ origin: "https://evil.example" })), false);
  assert.equal(sameOrigin(request({ origin: "null" })), false);
  assert.equal(sameOrigin(request({ origin: "http://127.0.0.1:3000", host: "127.0.0.1:3000" })), true);
  assert.equal(sameOrigin(request({ origin: "https://ayllo.vercel.app", host: "internal:3000", "x-forwarded-host": "ayllo.vercel.app" })), true);
  assert.equal(sameOrigin(request({ origin: "https://evil.example", host: "internal:3000", "x-forwarded-host": "ayllo.vercel.app" })), false);
  assert.equal(requestOrigin(request({ host: "internal:3000", "x-forwarded-host": "ayllo.vercel.app", "x-forwarded-proto": "https" })), "https://ayllo.vercel.app");
  assert.equal(requestOrigin(request({ host: "127.0.0.1:3000" })), "http://127.0.0.1:3000");
  assert.equal(appOrigin({ APP_URL: "https://ayllo.vercel.app/some/path" }), "https://ayllo.vercel.app");
  assert.equal(appOrigin({ APP_URL: "javascript:alert(1)" }), "");
  assert.equal(appOrigin({}), "");
});

// ---------------------------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------------------------
const jpeg = Uint8Array.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 2, 3, 250, 251, 252, 253, 254, 255]);

test("photos round-trip through the database store, byte for byte", async () => {
  const db = await createTestDb(), store = databaseStore(db);
  assert.equal(await store.get("photos/missing.jpg"), null);
  await store.put("photos/a.jpg", jpeg, "image/jpeg");
  const saved = await store.get("photos/a.jpg");
  assert.deepEqual(Array.from(saved!.bytes), Array.from(jpeg));
  assert.equal(saved!.contentType, "image/jpeg");
  await store.put("photos/a.jpg", Uint8Array.from([255, 216, 255, 1]), "image/jpeg");
  assert.equal((await store.get("photos/a.jpg"))!.bytes.length, 4, "A second put replaces the object");
  const large = new Uint8Array(1_200_000).map((_, i) => i % 251);
  await store.put("photos/large.jpg", large, "image/jpeg");
  assert.deepEqual((await store.get("photos/large.jpg"))!.bytes, large);
  await store.remove("photos/a.jpg"); await store.remove("photos/a.jpg");
  assert.equal(await store.get("photos/a.jpg"), null);
  await db.close();
});

test("photos round-trip through Supabase Storage, creating the private bucket when it is missing", async () => {
  const objects = new Map<string, { body: Uint8Array; type: string }>(), buckets = new Map<string, boolean>(), calls: string[] = [];
  const client: StorageClient = { storage: {
    async createBucket(id, options) { calls.push("createBucket:" + id + ":" + options.public); buckets.set(id, options.public); return { error: null }; },
    from(bucket) { return {
      async upload(path, body, options) { calls.push("upload:" + bucket + "/" + path); if (!buckets.has(bucket)) return { error: { message: "Bucket not found", statusCode: "404", status: 400 } }; objects.set(path, { body, type: options.contentType }); return { error: null }; },
      async download(path) { const found = objects.get(path); return found ? { data: new Blob([found.body as BlobPart], { type: found.type }), error: null } : { data: null, error: { message: "Object not found", statusCode: "404", status: 400 } }; },
      async remove(paths) { for (const path of paths) objects.delete(path); return { error: null }; },
    }; },
  } };
  const store = supabaseStore(client);
  await store.put("photos/a.jpg", jpeg, "image/jpeg");
  assert.deepEqual(calls, ["upload:photos/photos/a.jpg", "createBucket:photos:false", "upload:photos/photos/a.jpg"], "The bucket is created private, once, then the upload is retried");
  const saved = await store.get("photos/a.jpg");
  assert.deepEqual(Array.from(saved!.bytes), Array.from(jpeg));assert.equal(saved!.contentType, "image/jpeg");
  assert.equal(await store.get("photos/missing.jpg"), null);
  await store.remove("photos/a.jpg");
  assert.equal(await store.get("photos/a.jpg"), null);
  const broken: StorageClient = { storage: { async createBucket() { return { error: null }; }, from() { return {
    async upload() { return { error: { message: "Internal error", status: 500 } }; },
    async download() { return { data: null, error: { message: "Internal error", status: 500 } }; },
    async remove() { return { error: null }; },
  }; } } };
  await assert.rejects(supabaseStore(broken).put("photos/a.jpg", jpeg, "image/jpeg"));
  await assert.rejects(supabaseStore(broken).get("photos/a.jpg"), "An outage is an error, not a missing photo");
  assert.equal(storageMode({}), "database");
  assert.equal(storageMode({ SUPABASE_SECRET_KEY: "unit-test-not-real" }), "database", "The secret key alone is not enough");
  assert.equal(storageMode({ SUPABASE_SECRET_KEY: "unit-test-not-real", NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.example" }), "supabase");
});

// ---------------------------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------------------------
const authEnv = { NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.example", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_unit-test-not-real", APP_URL: "https://ayllo.example" };
type Call = { method: string; args: any };
// A stand-in for Supabase Auth: one known account, one wrong password, one address that does not exist.
function fakeAuth(options: { confirmEmail?: boolean } = {}) {
  const calls: Call[] = [];
  const client: AuthClient = { auth: {
    async signUp(credentials) {
      calls.push({ method: "signUp", args: credentials });
      if (credentials.email === "taken@example.com") return options.confirmEmail ? { data: { user: { id: "fake", identities: [] }, session: null }, error: null } : { data: null, error: { code: "user_already_exists", status: 422, message: "User already registered" } };
      return { data: { user: { id: "new-user" }, session: options.confirmEmail ? null : { access_token: "t" } }, error: null };
    },
    async signInWithPassword(credentials) {
      calls.push({ method: "signInWithPassword", args: credentials });
      if (credentials.email === "maya@example.com" && credentials.password === "correct horse battery") return { data: { session: { access_token: "t" } }, error: null };
      if (credentials.email === "unconfirmed@example.com") return { data: null, error: { code: "email_not_confirmed", status: 400, message: "Email not confirmed" } };
      return { data: null, error: { code: "invalid_credentials", status: 400, message: "Invalid login credentials" } };
    },
    async signInWithOtp(credentials) {
      calls.push({ method: "signInWithOtp", args: credentials });
      if (credentials.email === "nobody@example.com") return { error: { code: "otp_disabled", status: 422, message: "Signups not allowed for otp" } };
      if (credentials.email === "busy@example.com") return { error: { code: "over_email_send_rate_limit", status: 429, message: "For security purposes, you can only request this after 42 seconds." } };
      return { error: null };
    },
    async signOut(scope) { calls.push({ method: "signOut", args: scope }); return { error: null }; },
    async verifyOtp(params) { calls.push({ method: "verifyOtp", args: params }); return params.token_hash === "good-hash" ? { error: null } : { error: { code: "otp_expired", status: 403, message: "Email link is invalid or has expired" } }; },
    async exchangeCodeForSession(code) { calls.push({ method: "exchangeCodeForSession", args: code }); return code === "good-code" ? { error: null } : { error: { code: "flow_state_not_found", status: 404, message: "invalid flow state" } }; },
  } };
  return { client, calls };
}
function post(action: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://ayllo.example/api/auth/" + action, { method: "POST", headers: { origin: "https://ayllo.example", "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
}
async function auth(action: string, body: any, fake = fakeAuth(), headers: Record<string, string> = {}) {
  const response = await authApi(post(action, body, headers), action, body, { client: fake.client, env: authEnv });
  return { status: response.status, body: await response.json() as any, response, calls: fake.calls };
}

test("sign-up creates the account with the first name and reports whether an email must be confirmed", async () => {
  const direct = await auth("sign-up", { email: " New.Person@Example.com ", password: "long enough password", name: " Ana ", next: "/give" });
  assert.equal(direct.status, 200); assert.deepEqual(direct.body, { ok: true, needsConfirmation: false });
  assert.deepEqual(direct.calls[0].args, { email: "new.person@example.com", password: "long enough password", options: { data: { name: "Ana" }, emailRedirectTo: "https://ayllo.example/auth/confirm?next=%2Fgive" } });
  assert.ok(direct.response.headers.get("cache-control")?.includes("no-store"));
  const confirm = await auth("sign-up", { email: "new@example.com", password: "long enough password", name: "Ana" }, fakeAuth({ confirmEmail: true }));
  assert.deepEqual(confirm.body, { ok: true, needsConfirmation: true });
  // With email confirmation on, an existing address gets the same answer as a new one.
  const existing = await auth("sign-up", { email: "taken@example.com", password: "long enough password", name: "Ana" }, fakeAuth({ confirmEmail: true }));
  assert.deepEqual(existing.body, confirm.body); assert.equal(existing.status, confirm.status);
  const taken = await auth("sign-up", { email: "taken@example.com", password: "long enough password", name: "Ana" });
  assert.equal(taken.status, 409); assert.ok(taken.body.error.includes("already exists")); assert.ok(!JSON.stringify(taken.body).includes("registered"), "Provider text is not forwarded");
  // Invalid input never reaches the provider.
  for (const bad of [{ email: "not-an-email", password: "long enough password", name: "Ana" }, { email: "a@example.com", password: "short", name: "Ana" }, { email: "a@example.com", password: "long enough password", name: "" }, { email: "a@example.com", password: "long enough password", name: "<b>Ana</b>" }, { email: "a@example.com", password: "x".repeat(73), name: "Ana" }]) {
    const result = await auth("sign-up", bad);
    assert.equal(result.status, 400, JSON.stringify(bad)); assert.equal(result.calls.length, 0); assert.equal(typeof result.body.error, "string");
  }
  const offsite = await auth("sign-up", { email: "new@example.com", password: "long enough password", name: "Ana", next: "https://evil.example/steal" });
  assert.equal(offsite.calls[0].args.options.emailRedirectTo, "https://ayllo.example/auth/confirm?next=%2F", "An off-site next never reaches the email link");
});

test("sign-in accepts the right password and explains a wrong one without detail", async () => {
  const good = await auth("sign-in", { email: "Maya@Example.com", password: "correct horse battery" });
  assert.equal(good.status, 200); assert.deepEqual(good.body, { ok: true });
  assert.deepEqual(good.calls[0], { method: "signInWithPassword", args: { email: "maya@example.com", password: "correct horse battery" } });
  const wrong = await auth("sign-in", { email: "maya@example.com", password: "wrong password" });
  assert.equal(wrong.status, 401); assert.ok(wrong.body.error.includes("do not match")); assert.equal(wrong.body.ok, undefined);
  const unknown = await auth("sign-in", { email: "stranger@example.com", password: "wrong password" });
  assert.deepEqual(unknown.body, wrong.body, "A wrong password and an unknown address look the same"); assert.equal(unknown.status, wrong.status);
  const unconfirmed = await auth("sign-in", { email: "unconfirmed@example.com", password: "whatever it is" });
  assert.equal(unconfirmed.status, 403); assert.ok(unconfirmed.body.error.includes("Confirm your email"));
  const empty = await auth("sign-in", { email: "maya@example.com", password: "" });
  assert.equal(empty.status, 400); assert.equal(empty.calls.length, 0);
  assert.deepEqual(authFailure({ status: 500, message: "database is on fire at 10.0.0.3" }), { status: 502, message: "Sign-in is unavailable right now. Please try again in a moment." });
});

test("a magic link request gets the same answer whether or not the account exists", async () => {
  const known = await auth("magic-link", { email: "maya@example.com", next: "/matches" });
  const unknown = await auth("magic-link", { email: "nobody@example.com", next: "/matches" });
  assert.equal(known.status, 200); assert.deepEqual(known.body, { ok: true });
  assert.equal(unknown.status, known.status); assert.deepEqual(unknown.body, known.body);
  assert.deepEqual([...unknown.response.headers.keys()].sort(), [...known.response.headers.keys()].sort());
  assert.deepEqual(known.calls[0].args, { email: "maya@example.com", options: { emailRedirectTo: "https://ayllo.example/auth/confirm?next=%2Fmatches", shouldCreateUser: true } });
  const busy = await auth("magic-link", { email: "busy@example.com" });
  assert.equal(busy.status, 429); assert.ok(!busy.body.error.includes("42"), "Provider text is not forwarded");
  const invalid = await auth("magic-link", { email: "nope" });
  assert.equal(invalid.status, 400); assert.equal(invalid.calls.length, 0);
  // A provider that throws (network down) is an outage, not an account answer.
  const down: AuthClient = { auth: { ...fakeAuth().client.auth, async signInWithOtp() { throw new Error("fetch failed"); } } };
  const outage = await authApi(post("magic-link", { email: "maya@example.com" }), "magic-link", { email: "maya@example.com" }, { client: down, env: authEnv });
  assert.equal(outage.status, 503);
});

test("sign-out ends the session, and auth endpoints refuse cross-site, non-JSON and unknown requests", async () => {
  const out = await auth("sign-out", {});
  assert.equal(out.status, 200); assert.deepEqual(out.body, { ok: true }); assert.deepEqual(out.calls, [{ method: "signOut", args: { scope: "local" } }]);
  // Sign-out still answers when sign-in is not configured (nothing to end).
  const unconfigured = await authApi(post("sign-out", {}), "sign-out", {}, { env: {} });
  assert.deepEqual(await unconfigured.json(), { ok: true });
  assert.equal((await authApi(post("sign-in", { email: "maya@example.com", password: "x" }), "sign-in", { email: "maya@example.com", password: "x" }, { env: {} })).status, 503);

  const cross = await auth("sign-in", { email: "maya@example.com", password: "correct horse battery" }, fakeAuth(), { origin: "https://evil.example" });
  assert.equal(cross.status, 403); assert.equal(cross.calls.length, 0);
  const form = await auth("sign-in", { email: "maya@example.com", password: "correct horse battery" }, fakeAuth(), { "content-type": "text/plain" });
  assert.equal(form.status, 415); assert.equal(form.calls.length, 0);
  assert.equal((await auth("delete-everything", {})).status, 404);
  const fake = fakeAuth();
  assert.equal((await authApi(new Request("https://ayllo.example/api/auth/sign-out", { headers: { origin: "https://ayllo.example" } }), "sign-out", {}, { client: fake.client, env: authEnv })).status, 404, "GET is not an action");
  assert.equal(fake.calls.length, 0);

  // Development sign-in exists only where development sign-in is allowed.
  let cookie: string | null | undefined;
  const dev = (env: Record<string, string>) => authApi(post("dev-sign-in", { id: "demo-maya", name: "Maya", email: "maya@demo.ayllo.test" }), "dev-sign-in", { id: "demo-maya", name: "Maya", email: "maya@demo.ayllo.test" }, { env, setDevCookie: async value => { cookie = value; } });
  assert.equal((await dev({ AYLLO_DEV_AUTH: "true", NODE_ENV: "production" })).status, 404); assert.equal(cookie, undefined);
  assert.equal((await dev({ AYLLO_DEV_AUTH: "true", VERCEL: "1" })).status, 404); assert.equal(cookie, undefined);
  assert.equal((await dev({})).status, 404); assert.equal(cookie, undefined);
  assert.equal((await dev({ AYLLO_DEV_AUTH: "true" })).status, 200);
  assert.equal(devUserFromCookie(cookie!, { AYLLO_DEV_AUTH: "true" })?.displayName, "Maya");
});

test("/auth/confirm verifies the link and only ever redirects inside the app", async () => {
  const confirm = async (query: string, fake = fakeAuth()) => {
    const response = await confirmEmail(new Request("https://ayllo.example/auth/confirm?" + query), { client: fake.client, env: authEnv });
    return { status: response.status, location: response.headers.get("location"), calls: fake.calls, response };
  };
  const ok = await confirm("token_hash=good-hash&type=email&next=%2Fmatches");
  assert.equal(ok.status, 303); assert.equal(ok.location, "/matches");
  assert.deepEqual(ok.calls, [{ method: "verifyOtp", args: { type: "email", token_hash: "good-hash" } }]);
  assert.ok(ok.response.headers.get("cache-control")?.includes("no-store"));
  // Off-site and tricky destinations all fall back to the home page.
  for (const next of ["https://evil.example/", "//evil.example/", "/\\evil.example", "http://ayllo.example.evil.example/", "javascript:alert(1)", "/%0d%0aSet-Cookie:x=1", "evil.example", "https://ayllo.example.evil.example/matches", "/api/auth/sign-out", ""]) {
    const result = await confirm("token_hash=good-hash&type=email&next=" + encodeURIComponent(next));
    assert.equal(result.location === "/" || result.location === "/%0d%0aSet-Cookie:x=1", true, next + " -> " + result.location);
    assert.ok(!/[\r\n]/.test(result.location!));
  }
  // The Supabase template variable {{ .RedirectTo }} is an absolute URL of this app: it is reduced to its path.
  assert.equal((await confirm("token_hash=good-hash&type=email&next=" + encodeURIComponent("https://ayllo.example/auth/confirm?next=%2Fgive"))).location, "/give");
  assert.equal((await confirm("token_hash=good-hash&type=signup&next=" + encodeURIComponent("https://ayllo.example/me?tab=area"))).location, "/me?tab=area");
  assert.equal((await confirm("token_hash=good-hash&type=email&next=" + encodeURIComponent("https://ayllo.example/auth/confirm?next=https%3A%2F%2Fevil.example%2F"))).location, "/");
  // A bad or reused link goes back to the sign-in page, keeping the destination.
  const expired = await confirm("token_hash=used-hash&type=email&next=%2Fmatches");
  assert.equal(expired.location, "/login?error=link&next=%2Fmatches");
  const unknownType = await confirm("token_hash=good-hash&type=phone_change");
  assert.equal(unknownType.location, "/login?error=link"); assert.equal(unknownType.calls.length, 0);
  assert.equal((await confirm("next=%2Fmatches")).location, "/login?error=link&next=%2Fmatches");
  // The default email template comes back with a one-time code instead.
  const code = await confirm("code=good-code&next=%2Fmatches");
  assert.equal(code.location, "/matches"); assert.deepEqual(code.calls, [{ method: "exchangeCodeForSession", args: "good-code" }]);
  assert.equal((await confirm("code=other-browser")).location, "/login?error=link");
  assert.equal((await confirmEmail(new Request("https://ayllo.example/auth/confirm?token_hash=good-hash&type=email"), { env: {} })).headers.get("location"), "/login?error=unavailable");
});

test("redirect targets and identity claims are validated", () => {
  assert.equal(safeNextPath("/give?x=1#top"), "/give?x=1#top");
  assert.equal(safeNextPath("/"), "/");
  for (const bad of [undefined, null, 42, "", "give", "//evil.example", "https://evil.example", "/\\evil", "\\\\evil", "/a\nb", "x".repeat(2001), "/api/session", "mailto:a@example.com"]) assert.equal(safeNextPath(bad), "/", String(bad));
  assert.equal(safeNextPath("https://ayllo.example/board", "https://ayllo.example"), "/board");
  assert.equal(safeNextPath("https://ayllo.example/board"), "/", "Absolute URLs need the app origin to be known");
  assert.equal(safeNextPath("https://ayllo.example:8443/board", "https://ayllo.example"), "/");

  const claims = { sub: "11111111-1111-4111-8111-111111111111", email: "maya@example.com", role: "authenticated", user_metadata: { name: "Maya Lopez", admin: true } };
  assert.deepEqual(userFromClaims(claims), { userId: claims.sub, email: "maya@example.com", fullName: "Maya Lopez", displayName: "Maya Lopez" });
  assert.deepEqual(userFromClaims({ ...claims, user_metadata: {} }), { userId: claims.sub, email: "maya@example.com", fullName: null, displayName: "maya" }, "Without a name, the email local part is shown");
  assert.equal(userFromClaims({ ...claims, user_metadata: { name: "<img src=x>\nMaya" } })?.fullName, "img src=x  Maya");
  assert.equal(userFromClaims({ ...claims, sub: undefined }), null);
  assert.equal(userFromClaims({ ...claims, email: "" }), null);
  assert.equal(userFromClaims({ ...claims, is_anonymous: true }), null);
  assert.equal(userFromClaims(null), null);
});
