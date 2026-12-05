# Ayllo rebuild: Vercel + Supabase, no ChatGPT or OpenAI dependency

This is the contract every contributor (human or agent) follows during the rebuild. Branch: `rebuild/vercel-supabase`. The previous stack (Vinext on Cloudflare Workers, D1, R2, ChatGPT Sites sign-in) stays on `redesign/app-shell-ui` as a fallback.

## Target

| Concern | Before | After |
|---|---|---|
| Hosting | ChatGPT Sites (Cloudflare Workers, Vinext) | Vercel, standard Next.js 16 app router, Node runtime |
| Database | Cloudflare D1 (sqlite) | Supabase Postgres |
| Sign-in | "Sign in with ChatGPT" headers | Supabase Auth: email + password, and magic link |
| Photos | Cloudflare R2 | Supabase Storage, with a Postgres fallback |
| AI | OpenAI only | Any provider behind one interface (Anthropic and OpenAI first) |
| Calls | Vapi + Twilio Verify | Unchanged |

Business rules do not change: matching, My area radius, blocklist, reservations, pickup plans, reports, blocks, the 10 AI calls per user per day, the call state machine.

## Platform layer (`lib/platform/`)

All hosting-specific code lives here. Nothing outside this folder imports `postgres`, `@electric-sql/pglite`, `@supabase/*`, or reads cookies for identity.

- `env.ts`: `export const env` typed view of `process.env`.
- `db.ts`: `getDb(): Db`. The interface mirrors what the code already uses, so call sites barely change:
  ```ts
  interface Statement { bind(...args: unknown[]): Statement; first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<{ meta: { changes: number } }> }
  interface Db { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<{ meta: { changes: number } }[]> }
  ```
  SQL is written in the Postgres dialect with `?` placeholders (the adapter rewrites them to `$1..$n`). `batch` runs in one transaction. Drivers: `postgres` when `DATABASE_URL` is set (Supabase transaction pooler, `prepare: false`); PGlite in `.data/pglite` otherwise, for local development and tests only (refused when `VERCEL` or `NODE_ENV=production` without `DATABASE_URL`). `bigint` and `count(*)` come back as JS numbers.
- Schema: one source of truth in `supabase/migrations/*.sql`. PGlite applies the same files at startup. Ids are `text`, timestamps are `bigint` milliseconds, flags stay `integer` 0/1, user ids are `text` (the Supabase auth uid, no foreign key to `auth.users`). RLS is enabled on every table with no policies, and `anon`/`authenticated` have no grants: only the server reaches the data, over the direct connection. Drizzle and the sqlite migrations are removed.
- `auth.ts`: `getUser(): Promise<{ userId: string; email: string; fullName: string | null; displayName: string } | null>`. Supabase session cookies through `@supabase/ssr`. The display name comes from `user_metadata.name` (display only, never authorization) or the email local part. Development and tests: when `AYLLO_DEV_AUTH=true`, and never when `VERCEL` is set or `NODE_ENV=production`, the headers `x-dev-user-id`, `x-dev-user-email`, `x-dev-user-name` (percent-encoded) define the user. The Python suites use them.
- `storage.ts`: `put(key, bytes, contentType)`, `get(key)`, `remove(key)`. Supabase Storage bucket `photos` (private) when `SUPABASE_SECRET_KEY` is set, otherwise a `photo_blobs` table (bytea). Photos are always served by `GET /api/photos/<uuid>.jpg`, so stored URLs never change.
- Background work: the call queue dispatch that the Worker ran with `ctx.waitUntil` now runs with `after()` from `next/server` after successful non-GET `/api/*` requests.

## HTTP contract

Existing JSON endpoints keep their shapes (`/api/listings`, `/api/mine`, `/api/matches`, `/api/needs`, `/api/safety`, `/api/enrichment`, `/api/profile`, `/api/voice/*`, `/api/photos/*`). Changes:

- `GET /api/session` → `{ user: { name, email, area, radius } | null, aiAvailable, places }`
- `POST /api/auth/sign-up` `{ email, password, name }` → `{ ok, needsConfirmation }`
- `POST /api/auth/sign-in` `{ email, password }` → `{ ok }`
- `POST /api/auth/magic-link` `{ email }` → `{ ok }` (always the same answer, whether or not the account exists)
- `POST /api/auth/sign-out` → `{ ok }`
- `GET /auth/confirm?token_hash=…&type=…&next=…` verifies an email link, sets the session, redirects to `next` (same-origin paths only)
- Mutating requests still require a same-origin `Origin` header and JSON.

The browser never talks to Supabase directly and never holds a Supabase key: components call these endpoints only.

## AI layer (`lib/ai/` + `lib/community/enrichment.ts`)

`enrichment.ts` keeps its exports and signatures (`aiReady(env)`, `guideRequest`, `draftRequest`, `suggestAttributes`, each with an injectable `fetcher` for tests). Providers are adapters with one method: "given instructions, input and a JSON schema, return the parsed JSON or null". Environment: `AI_PROVIDER` (`anthropic` | `openai`; default: the provider whose key is present, Anthropic first), `AI_MODEL` (optional override), `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `AI_ENABLED` (`false` turns AI off). Legacy `AI_MATCHING_ENABLED=false` still turns it off. Plain `fetch`, no SDK dependency. Without any key the app works with set questions.

## Routes and UI

- During the rebuild the current vanilla interface keeps working, so the app is deployable before the redesign lands.
- There is no `app/layout.tsx`. Each route group has its own root layout: `app/(auth)/` (sign-in pages) and `app/(redesign)/` (the new React interface). This keeps parallel work conflict-free.
- The redesign follows `docs/redesign-brief.md`: real pages (`/matches`, `/board`, `/item/[id]`, `/ask`, `/ask/talk`, `/give`, `/me`), design tokens as CSS variables, components in `components/ayllo/`, browser API client and types in `lib/client/`.

## Environment variables

```
NEXT_PUBLIC_SUPABASE_URL            Supabase project URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY  publishable key (safe for the browser, used server-side for Auth)
DATABASE_URL                        Supabase transaction pooler connection string (server only)
SUPABASE_SECRET_KEY                 optional: enables Supabase Storage for photos (server only)
APP_URL                             public origin, e.g. https://ayllo.vercel.app (email links, call webhooks)
AI_PROVIDER, AI_MODEL, ANTHROPIC_API_KEY, OPENAI_API_KEY, AI_ENABLED
VOICE_*, VAPI_*, TWILIO_*, PHONE_ENCRYPTION_KEY   unchanged, see docs/voice-setup.md
AYLLO_DEV_AUTH                      local tests only
```

Secrets live in `.env.local` (ignored by Git) and in Vercel project settings. Never in tracked files: the repository is public.

## Rules for everyone

- Node 22: prefix commands with `export PATH="$HOME/.nvm/versions/node/v22.23.5/bin:$PATH"`.
- Stay inside the files you own. If you need a change elsewhere, write it in your final report instead of making it.
- All existing behavior tests must pass at the end of your work, ported where the platform changed.
- Commit locally with clear messages. Never push. Never place a real phone call or send an SMS.
- No new dependency unless your brief names it.
