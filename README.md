# Ayllo — BFH Team

[Open the public app](https://neighborline-community-gaoussou.gaoussou-keita441104.chatgpt.site)

A public community-sharing app with a photo-led frontend. Built from the maintained Sites Vinext starter, with TypeScript API routes, D1 records, R2 photos, and dispatch-owned ChatGPT sign-in.

## User flow

Anyone can browse. Sign in to photograph an item or choose up to four photos, add a clear title, category, condition, first name, neighborhood and pickup notes, preview, and publish. The same listing appears in the main feed and the Freshly shared strip during its first 24 hours. The item remains in the main feed after the strip expires.

Interest requests do not reserve an item. The owner accepts exactly one request with an atomic conditional database update. Reserved items immediately leave the public feed. The owner can save a private pickup plan, visible only to the owner and accepted recipient. Releasing a reservation clears the private plan and returns the item to browsing. After the handoff the owner marks it given; it stays in history and is excluded from public queries. Open boards refresh every 15 seconds, on focus, and after a mutation. Server-side checks always prevent requesting a reserved or given item even if a visitor has stale UI.

## Photos and camera

Choose JPG, PNG, or WebP photos up to 8 MB each, maximum four. The browser resizes to 1400px and encodes JPEG before uploading, discarding embedded metadata. Take a photo uses an explicitly requested camera stream with no audio, prefers the rear camera, and stops tracks on capture, close, tab hiding or navigation. A native capture input is used when the browser camera API is unavailable. Camera permission and a working camera are required; ordinary file selection remains available. Draft previews can be explored anonymously; publishing requires sign-in. Unpublished reviewed drafts and bookmarks are stored only on the device. Published records and images are shared.

## Included and deferred

Live: photo listings, public feed, new-post strip, authenticated writes, requests, owner-only status updates, private pickup plans, history. Example cards are explicitly labeled and do not represent real people or available inventory. Funding cards are illustrative and only record demo pledges; no money is charged. Live checkout, two-way messaging, moderation/reporting and automated notifications are later work. Optional phone introductions are implemented behind disabled provider switches. See [Phone setup](docs/voice-setup.md) for configuration and live-test requirements.

## Development

Requires Node.js 22.13 or newer. From a fresh clone:

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_sleepy_millenium_guard.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_unknown_vin_gonzales.sql
npm run dev
```

Open the URL printed by the dev server. Local Sign in with ChatGPT simulates a test user; production uses platform-owned authentication. Apply each local migration only once. Generate an additional migration with `npm run db:generate` when the schema changes; do not edit applied migrations.

`npm run check` checks browser JavaScript. `npx tsc --noEmit` checks TypeScript. To run the multi-user integration suite, start the built Worker with `npm start -- --port 8787`, then run `python tests/status-flow.py http://127.0.0.1:8787` in another terminal. These tests create local test data and must never target production. They test item ownership, reservations, private pickup details, completion, simultaneous donor approvals, withdrawal, and expiry.

`frontend/` contains the authored interface. The build synchronizes browser assets into `public/`; the root route serves `frontend/index.html`. `app/api/` contains the TypeScript API. `db/` defines the data model and `drizzle/` contains migrations. Hosted deployment uses Sites with D1 and R2; deploying this on another platform requires equivalent storage and authentication integration. Dependencies, local databases, drafts, and runtime credentials are excluded from Git.

D1 migrations and Drizzle metadata are in drizzle/. Do not replay already applied migrations. The public Site identity is preserved in .openai/hosting.json.

## Example photo sources

Photographs from Unsplash, stored under public/images. These are illustrative stock photos, not photos of actual platform users or donated inventory.

- Friends: https://images.unsplash.com/photo-1529156069898-49953e39b3ac
- Chair: https://images.unsplash.com/photo-1598300042247-d088f8ab3a91
- Sofa: https://images.unsplash.com/photo-1555041469-a586c61ea9bc
- Books: https://images.unsplash.com/photo-1544947950-fa07a98d237f
- Clothing: https://images.unsplash.com/photo-1489987707025-afc232f7ea0f
- Garden: https://images.unsplash.com/photo-1416879595882-3373a0480b5b
- Food: https://images.unsplash.com/photo-1542838132-92c53300491e

## Related requests and duplicate fulfillment

Recipients explicitly group alternative donor requests under one need, such as One study chair. A category alone does not identify a duplicate need. Requests expire after 48 hours and can be withdrawn. Acceptance uses a D1 transaction: the item must be available, the exact request must still be active, and its need must still be open. Reserving one item marks the need reserved, blocking all other donor approvals for that need. Confirmed handoff marks the need fulfilled. I got this elsewhere closes the need and releases any existing reservation. Reopening a closed need leaves old requests withdrawn; recipients must send fresh requests. Owners can still review old requests, but cannot approve withdrawn, expired, already covered or fulfilled needs.

## Phone introductions

The interface now includes private verified-phone settings, per-item and per-need opt-ins, call progress, and a no-call simulation. Vapi/Twilio integration, temporary holds and guarded transfers are implemented but stay disabled until credentials and agreed real-phone tests are ready. Matching uses conservative category/neighborhood/detail rules; the AI handles the phone conversation. Run `npm run test:voice` for isolated tests that place no calls. Read [the phone setup guide](docs/voice-setup.md) before enabling anything.
