# Ayllo — BFH Team

Post what your home needs, once.
Ayllo keeps suitable furniture and household items in your match inbox, with a reason.
Neighbors choose a recipient, agree on pickup privately, and give useful things a second home.

[Open the public app](https://neighborline-community-gaoussou.gaoussou-keita441104.chatgpt.site)

## What is live, what needs configuration

- **Live:** furniture and household posts, camera/photos, posted needs, persistent in-app matches and unread counts, match reasons, requests, atomic reservations, private pickup plans, owner-confirmed completion, reporting and account blocking. Sign-in uses ChatGPT; anonymous visitors can browse.
- **Optional provider integration:** AI photo/text suggestions use a backend OpenAI adapter and require an API key plus an explicit enable switch. Users must check suggested attributes. Without the provider, editable details and deterministic text matching work normally.
- **Twilio verification:** backend send/check endpoints and trial errors are wired. Credentials belong only in encrypted Site runtime variables or ignored local .dev.vars. The supplied credentials failed a read-only authentication check; verification stays OFF until corrected. No real SMS delivery is claimed.
- **Calls:** Vapi integration remains OFF. “Try a simulated call” is an explicitly labeled example that never dials. Verification does not activate calls.
- **Phase 2:** food, funding/payments, notification SMS, translations, approximate-distance matching and independent call-queue recovery. Funding and other legacy records remain intact but their demo entry points are hidden.

## A two-person demo

1. Sign in and post a need: “A small study chair”, neighborhood “Maplewood”, description “A small grey chair”. No photo or phone is required.
2. A second account posts an actual chair photo with the same neighborhood and useful details. No phone preference is required.
3. The recipient opens **My matches**, reads why it fits, and sends a request using that same need. A match does not reserve inventory.
4. The giver accepts. The item leaves the feed and match inbox immediately; other approvals for the same need are blocked. Save a private pickup plan with a mutually agreed daytime public meeting spot.
5. After the handoff, the giver marks it given. Keep the record in history. “I got this elsewhere” closes a need and prevents late approvals.

Matches are persisted during posting/reopening; the recipient does not need an open browser. In-app refresh runs every 15 seconds and on focus. **Check again** recomputes matches for existing open needs. Neighborhood comparison normalizes case, spacing and punctuation; it does not infer distance or adjacency. Relevance labels are not probabilities. Confirmed attributes support scoring, but unknown or unprovided details are never guaranteed.

## Privacy and trust limits

Only the recipient can read or dismiss their match alerts. Availability, open-need status, temporary holds and blocks are rechecked when reading and accepting. A block is enforced in both directions for signed-in feeds, alerts, requests, approvals and phone eligibility; it releases mutual reservations, clears the private plan and withdraws requests. Unblocking does not restore old requests. Public listings remain accessible anonymously.

Reports are private database records for the project team; this prototype does not have staffed moderation or automated item-safety certification. Do not publish phone numbers or exact addresses in public descriptions; use the private plan for precise pickup arrangements. Handoff completion is owner-confirmed, not two-sided.

## Photos

Choose up to four JPG/PNG/WebP photos, at most 8 MB per original. Browser uploads and camera captures resize to 1400 px and enforce a 1,300,000-character processed JPEG data-URL cap per photo. Four processed photos fit below the 6,000,000-byte server body limit with room for listing details. Camera streams use no microphone and stop on capture, closing, hiding the page or navigation. Authenticated published photos are public; unpublished drafts stay on the device.

## Development

Requires Node.js 22.13 or newer. From a fresh clone:

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_sleepy_millenium_guard.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_unknown_vin_gonzales.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_sad_molten_man.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0003_noisy_ironclad.sql
npm run dev
```

Open the URL printed by the dev server. Local Sign in with ChatGPT simulates a test user; production uses platform-owned authentication. Apply each local migration only once. Generate an additional migration with `npm run db:generate` when the schema changes; do not edit applied migrations.

`npm run check` checks browser JavaScript. `npx tsc --noEmit` checks TypeScript. To run the multi-user integration suite, start the built Worker with `npm start -- --port 8787`, then run `python tests/status-flow.py http://127.0.0.1:8787` in another terminal. These tests create local test data and must never target production. They test item ownership, reservations, private pickup details, completion, simultaneous donor approvals, withdrawal, and expiry.

`frontend/` contains the authored interface. The build synchronizes browser assets into `public/`; the root route serves `frontend/index.html`. `app/api/` contains the TypeScript API. `db/` defines the data model and `drizzle/` contains migrations. Hosted deployment uses Sites with D1 and R2; deploying this on another platform requires equivalent storage and authentication integration. Dependencies, local databases, drafts, and runtime credentials are excluded from Git.

D1 migrations and Drizzle metadata are in drizzle/. Do not replay already applied migrations. The public Site identity is preserved in .openai/hosting.json.


## Verification

Run npm run check, npx tsc --noEmit, npm run test:community and npm run test:voice. Against a **local built Worker only**, run python tests/status-flow.py http://127.0.0.1:8787 and python tests/community-flow.py http://127.0.0.1:8787. These integration tests create local test data and must not target production. Provider tests use fakes; they do not send SMS, place calls or consume AI credits.

The tests cover private/deduplicated alerts, relevance conflicts, stale matches, four near-limit photo uploads, competing reservations, fulfillment elsewhere, blocking and report access. All applied migrations are immutable; add a new migration for schema changes.

## Teammate handoff

Read [Provider configuration and acceptance checks](docs/provider-handoff.md), [Twilio testing](docs/twilio-verification.md) and [Phone integration details](docs/voice-setup.md). No real credentials belong in this repository. Keep calls off until the agreed real-device tests pass.

Authored frontend files live in frontend/. public/app.js, public/voice.js, public/community.js and public/styles.css are generated copies retained in Git for source compatibility; edit frontend/ and run the build. Keep the Ayllo visible name. Existing repository URL, Site URL and browser-storage keys remain stable to preserve links and saved drafts.

Example photos: Unsplash. Examples are clearly labeled and never create real alerts or reservations.

## Description-first requests

Request an item has no camera, file upload or condition selector. Describe what you need, add a short title and neighborhood, then review and publish. Pickup preferences are optional. Give an item retains its required photograph. Old saved request drafts do not bring photos into the new request flow.

Optional browser dictation requires a consent checkbox and an explicit start. Your browser may send audio to its speech provider; Ayllo receives text and does not record or store audio. Dictation ends on closing, previewing, page hiding or navigation, and has a one-minute cap. It is not available in every browser; typing always works. Actual speech recognition depends on the browser, microphone permission and recognition service. Tests use fake recognizers.

The optional request-draft backend adapter can turn a description into editable wording after an explicit click. The current Talk to Ayllo path also has a request-conversation adapter for follow-up questions, enabled only after provider configuration and consent. It creates an editable title and description, never publishes, and requires the existing AI_MATCHING_ENABLED switch and OPENAI_API_KEY. Both AI features share the daily usage limit. AI is not enabled in this deployment. Provider failures preserve the original text. Run npm run test:request for dictation lifecycle checks.

## Two ways to request

Request an item opens two choices: Talk to Ayllo and Type it myself. Both produce the same structured text request and an editable summary. Publishing requires checking that the summary is correct and then explicitly pressing Publish request. Photos remain exclusive to Give an item.

With paid providers disabled, Talk to Ayllo is clearly labeled a guided demo with fixed questions, not a live AI conversation. It asks for the item, preferences, neighborhood, pickup preferences and first name one at a time. Answers can be typed or transcribed with browser speech after consent. Questions can be read aloud on a click. No speech operation publishes a request; changing paths preserves the draft. Demo answers stay in the local draft. Publishing submits only reviewed listing fields, excluding the raw question-answer state. Enabled live AI separately sends consented turns through the backend. A live question-and-answer adapter is included behind the disabled provider switch; it requires configuration and real-provider acceptance testing before use. Paid AI, calls and verification texts stay off.

Published requests use compact text cards with a category icon, description, neighborhood and an I can help action. Request detail views do not display legacy or example photos; stored legacy records are preserved.
