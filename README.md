# Ayllo — BFH Team

Post what your home needs, once.
Ayllo keeps suitable items, from phones and coats to furniture, in your match inbox, with a reason. People can ask for anything a neighbor could give away; weapons, tasers, explosives, drugs, medication, alcohol and tobacco are refused by the server.
Neighbors choose a recipient, agree on pickup privately, and give useful things a second home.

Ayllo is a Next.js app that runs on Vercel with Supabase (Postgres, Auth and Storage). To put it online, follow [Deploy on Vercel](docs/deploy-vercel.md). To try it on your computer, see [Development](#development).

## What is live, what needs configuration

- **Live:** posts for any item, My area (neighborhood and travel distance), camera/photos, posted needs, persistent in-app matches and unread counts, match reasons, requests, atomic reservations, private pickup plans, owner-confirmed completion, reporting and account blocking. People sign in with an email and password or an emailed link; anonymous visitors can browse.
- **Optional provider integration:** AI photo/text suggestions go through a backend adapter and need an AI provider key on the server (Anthropic or OpenAI, see [AI providers](docs/ai-providers.md)); `AI_ENABLED=false` turns them off. Users must check suggested attributes. Without the provider, editable details and deterministic text matching work normally.
- **Twilio verification:** backend send/check endpoints and trial errors are wired. Credentials belong only in the Vercel project's environment variables or the ignored local `.env.local`. The supplied credentials failed a read-only authentication check; verification stays OFF until corrected. No real SMS delivery is claimed.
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

## Sign-in

`/login` offers three ways in: sign in with an email and password, create an account (first name, email, password), or receive a sign-in link by email. A link request gets the same answer whether or not the address has an account. Email links come back to `/auth/confirm`, which verifies them and only ever redirects inside the app. Sign-out is in My corner, Settings.

Accounts live in Supabase Auth. The browser never talks to Supabase and never holds a Supabase key: the pages call `/api/auth/*` on this server, which sets an HTTP-only session cookie. The first name is used for display only, never for permissions.

## Hosting

Vercel runs the Next.js app; Supabase provides Postgres, Auth and (optionally) Storage for photos. Every table has Row Level Security on with no policy, and the `anon` and `authenticated` roles have no rights: the database is reachable only from the server, through `DATABASE_URL`. [Deploy on Vercel](docs/deploy-vercel.md) is a step-by-step guide, including where each setting comes from in the Supabase dashboard. `.env.example` lists every variable.

## Development

Requires Node.js 22.13 or newer. No account and no database server are needed to run it locally:

```sh
npm ci
cp .env.example .env.local    # then set AYLLO_DEV_AUTH=true in .env.local
npm run dev                   # http://localhost:3000
npm run seed                  # in a second terminal: demo neighbors, items, matches, a pickup plan
```

- **Database.** With `DATABASE_URL` empty, the app uses PGlite, a Postgres that runs inside Node and keeps its files in `.data/pglite`. The schema in `supabase/migrations/` is applied automatically. Delete `.data/` and restart for an empty database. PGlite is refused on Vercel and in production mode.
- **Sign-in.** With `AYLLO_DEV_AUTH=true`, `/login` shows a **Local development sign-in** panel with the demo neighbors that `npm run seed` creates (Maya and Andre have matches, Luis and Priya have requests to answer). Tests use the same switch through `x-dev-user-id` and `x-dev-user-email` request headers. It is ignored on Vercel and in production mode, whatever its value.
- **Real sign-in locally.** Put `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` and add `http://localhost:3000/auth/confirm` to the project's redirect URLs (see the deploy guide). Accounts are then real Supabase accounts, while the data stays in your local PGlite unless `DATABASE_URL` is also set.
- **Photos.** Stored in the `photo_blobs` table, or in a private Supabase Storage bucket named `photos` when `SUPABASE_SECRET_KEY` is set. Either way they are served from `/api/photos/<id>.jpg`.

Where things are: `frontend/` is the authored interface (plain HTML, CSS and JavaScript); `npm run dev` and `npm run build` copy it into `public/`, and `/` serves it. `app/api/` is the TypeScript API, `app/(auth)/` the sign-in pages. `lib/platform/` holds everything hosting-specific (environment, database, sign-in, photo storage); `lib/community/` and `lib/voice/` hold the product rules. `supabase/migrations/` is the database schema: add a new file for a schema change, never edit one that has been applied.

## Verification

```sh
npm run check              # browser JavaScript syntax
npx tsc --noEmit           # TypeScript
npm run test:community     # matching, alerts, blocking, AI fallbacks
npm run test:voice         # phone introductions with fake providers
npm run test:platform      # database adapter, photo storage, sign-in endpoints
npm run test:ai            # AI provider adapters with fake providers
npm run test:request       # request flow and dictation lifecycle
npm run test:integration   # builds, boots a local server, runs the three Python HTTP suites
```

All of them run on your computer with an in-memory or temporary PGlite database. Provider tests use fakes: they send no email or SMS, place no call, create no Supabase account and consume no AI credit. `npm run test:integration` needs Python 3; it starts the built app on a free port with a temporary database, runs `tests/phone-api.py`, `tests/status-flow.py` and `tests/community-flow.py`, then checks that a production server refuses development sign-in and the local database. The Python suites refuse any address that is not local.

The tests cover private/deduplicated alerts, relevance conflicts, stale matches, four near-limit photo uploads, competing reservations, fulfillment elsewhere, blocking and report access, item ownership, private pickup details, completion, simultaneous donor approvals, withdrawal and expiry.

## Teammate handoff

Read [Provider configuration and acceptance checks](docs/provider-handoff.md), [Twilio testing](docs/twilio-verification.md) and [Phone integration details](docs/voice-setup.md). No real credentials belong in this repository. Keep calls off until the agreed real-device tests pass.

Authored frontend files live in frontend/. public/index.html, public/app.js, public/voice.js, public/community.js, public/request-assist.js, public/request-flow.js and public/styles.css are generated copies retained in Git; edit frontend/ and run the build. Keep the Ayllo visible name. The repository URL and browser-storage keys remain stable to preserve links and saved drafts.

Example photos: Unsplash. Examples are clearly labeled and never create real alerts or reservations.

## Description-first requests

Request an item has no camera, file upload or condition selector. Describe what you need, add a short title and neighborhood, then review and publish. Pickup preferences are optional. Give an item retains its required photograph. Old saved request drafts do not bring photos into the new request flow.

Optional browser dictation requires a consent checkbox and an explicit start. Your browser may send audio to its speech provider; Ayllo receives text and does not record or store audio. Dictation ends on closing, previewing, page hiding or navigation, and has a one-minute cap. It is not available in every browser; typing always works. Actual speech recognition depends on the browser, microphone permission and recognition service. Tests use fake recognizers.

The optional request-draft backend adapter can turn a description into editable wording after an explicit click. Talk to Ayllo also has a request-conversation adapter for follow-up questions, enabled only after provider configuration and consent. It creates an editable title and description, never publishes, and requires an AI provider key on the server (see [AI providers](docs/ai-providers.md)). Both AI features share the daily usage limit of 10 calls per user. Provider failures preserve the original text. Run npm run test:request for dictation lifecycle checks.

## My area and distance

Each signed-in person saves a neighborhood and a travel distance (my neighborhood only, 1, 3, 5 or 10 miles) in My corner, Settings. Requests use it without asking. The same neighborhood always matches. For about 80 New York City neighborhoods, Ayllo knows an approximate center and also matches givers within the chosen distance; other neighborhood names match only when spelled the same. No street address is ever stored. Phone-call introductions still use the same-neighborhood rule.

## Two ways to request

Request an item opens two choices: Talk to Ayllo and Type it myself. Both produce the same structured text request and an editable summary. Publishing requires checking that the summary is correct and then explicitly pressing Publish request. Photos remain exclusive to Give an item.

Talk to Ayllo is a hands-free voice chat. One screen explains what happens to the voice and text; pressing Start talking is the consent and the user gesture the browser needs for the microphone and speech. Ayllo then greets the user out loud ("How can I help you today? You can ask for anything"), listens, sends the answer, speaks the next question and listens again, with no form and no extra buttons. The orb can be tapped to skip Ayllo's speech or to finish an answer early, and a text box is always there for typing instead. Collected fields appear as chips above the chat. When everything is collected, the chat hands over to the same editable summary as the form.

Ayllo never asks where the person lives. The neighborhood and travel distance come from My area (Settings in My corner), set once on the first conversation. With live AI (signed in, an AI provider key configured), each answer goes through the request-conversation adapter together with the earlier questions and answers, so the model understands when the person changes their mind ("a phone... no, a chair... actually a phone"): the newest item always replaces the old one. It stops once the item is known and details and pickup were asked once (a server rule also stops it after five turns). Prohibited items are refused on the server before the model is called. Signed-out visitors are offered sign-in, or the same chat with set questions. Without AI, or if the provider fails, the chat continues with set questions: item, details, pickup and first name, where "skip" works for optional ones and "actually, a phone" changes the item. Speech uses the browser's Web Speech API (best in Chrome and Edge); where it is missing, the chat still works by typing. No speech operation publishes a request. Publishing submits only reviewed listing fields, excluding the raw conversation. Calls and verification texts stay off.

Published requests use compact text cards with a category icon, description, neighborhood and an I can help action. Request detail views do not display legacy or example photos; stored legacy records are preserved.
