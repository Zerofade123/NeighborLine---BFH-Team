
# Ayllo phone introductions

The integration is implemented, but real calls and verification texts are OFF until provider configuration and agreed real-device tests are complete. The in-app simulation never dials numbers, sends messages, or changes inventory.

## What runs where

- The browser provides private phone preferences, verification forms, explicit item/need opt-ins, introduction history, and a simulated call.
- The TypeScript API stores encrypted phone profiles and validates account ownership.
- Postgres (Supabase) stores opt-ins, job states, call attempts, and temporary matching holds.
- Vapi provides the AI voice conversation and server-controlled phone transfer.
- Twilio Verify confirms phone ownership via SMS. An outbound-capable number imported into Vapi supplies telephone service.

## Matching and inventory

The first release uses conservative rules, not an AI relevance guarantee: same category and normalized neighborhood, compatible item type, and overlapping descriptive details. Equally scored candidates prefer the oldest open need. It is not a geographic-radius or embedding search.

Only item offers with per-item auto-introduction consent, and open needs with per-need recipient consent, are eligible. Both people must have verified numbers, the appropriate account preference enabled, and calls unpaused. A test deployment restricts both SMS verification and outbound calls to the configured test-number allowlist.

One atomic database claim gives a call job a four-minute hold. Competing call jobs and manual approvals cannot consume the held item or need. One recipient and one giver are contacted through at most one active introduction at a time. Temporary holds are separate from a reservation.

An explicit, clearly affirmative recipient response is required before reserving both the item and need in one database transaction. The backend chooses the giver's verified number; the model cannot supply arbitrary destinations. Withdrawn or fulfilled needs, revoked consent, expired holds and repeated callbacks cannot create another reservation or transfer.

Declining applies to that item/need pair; it does not close the need. Both yes and no require the recipient's actual confirmed reply; ambiguity triggers clarification. The server ends a declined/paused call. The next eligible recipient is considered for the item. There is a 15-minute recipient cooldown and a maximum of five outbound attempts in a rolling 24-hour period, counted in the immutable `call_attempts` ledger. Retries count as attempts. Failed/no-answer jobs may receive one explicit participant-requested retry, up to two call attempts total; an early retry returns a clear cooldown message instead of silently queuing an immediate call. An uncertain outbound API result is never automatically retried because the provider may already have accepted the first call.

Calls use the same item/type relevance checks as in-app matching, with conservative same-category and same-neighborhood requirements. Relevance is checked again before acceptance, so editing the need can invalidate an old call. Participant locks include active transfers in either role. Each outbound attempt carries `metadata.aylloAttempt`; a delayed callback from an older attempt cannot bind to a newer retry. A late connection after consent revocation is stopped. Call control requires the provider call to remain in progress. Pausing an accepted introduction ends calling while preserving the reservation for manual pickup planning.

Call completion or a successful transfer-control response is NOT proof the giver answered or that pickup happened. The state remains pickup pending until the existing handoff flow confirms given. Existing private pickup plans remain available. Call transfer failures do not silently release an accepted reservation.

## Durable work and recovery

Publishing an offer or need, changing a relevant setting, and receiving a call callback trigger a bounded background dispatch that runs right after the response is sent (Next.js `after()`). Queue entries and holds are durable database rows. Decline and terminal callbacks can advance the next match without a browser staying open.

The deployment has no independently configured periodic scheduler. A queued job held by a cooldown resumes on the next relevant app mutation/callback. Expired holds stop blocking public availability and manual approvals by timestamp even before a cleanup pass. Cleanup and best-effort provider cancellation happen on the next dispatch. A production rollout should add periodic queue recovery, for example a Vercel Cron Job; the app alone does not provision one.

## Server configuration

Set credentials as environment variables in the Vercel project settings (mark them Sensitive) and redeploy after a change. For local development, use the ignored `.env.local`. Never put credentials in frontend files or commit them to GitHub. .env.example lists the names without real values.

- VOICE_CALLS_ENABLED: false until approved test calls pass.
- VOICE_VERIFICATION_ENABLED: false until agreed verification tests are ready.
- VOICE_MODE: test initially; live only after testing and explicit operational approval.
- VOICE_PUBLIC_URL: exact deployed HTTPS origin. Optional: when empty, APP_URL is used. The Vapi webhook is this origin followed by `/api/voice/webhook`.
- VOICE_TEST_NUMBERS: comma-separated, explicitly agreed E.164 test numbers, including giver and recipient.
- VOICE_TRUST_TEST_NUMBERS: demo only. When true, in test mode, and while Twilio Verify is not configured, the allowlisted test numbers are accepted without a text message (Twilio trial accounts cannot create a Verify service). Any other number is refused, calls stay paused until the person enables them, and live mode always requires SMS verification.
- PHONE_ENCRYPTION_KEY: base64-encoded 32-byte AES key. Keep a secure backup; changing it without migrating encrypted data makes existing phone numbers unreadable.
- VAPI_API_KEY: private provider API key.
- VAPI_PUBLIC_KEY: provider public key used server-side to authenticate live call control.
- VAPI_ASSISTANT_ID: saved assistant created by the setup script or configured in the dashboard.
- VAPI_PHONE_NUMBER_ID: imported outbound-capable phone number.
- VAPI_WEBHOOK_SECRET: a strong random bearer token shared with Vapi's saved server credential.
- TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID: credentials for the verification service.

Create a Vapi Custom Credential of type Bearer Token. Its Authorization header must contain the same VAPI_WEBHOOK_SECRET. Set VAPI_SERVER_CREDENTIAL_ID locally for the setup script. The assistant's server URL must be stored on the saved assistant, not overridden on each call: Vapi withholds saved credentials when the server URL is supplied in a call request.

After setting the local environment values, explicitly run:

    node --env-file=.env.local scripts/configure-voice.mjs

This creates or updates a saved assistant and prints its assistant ID; it places no calls. Do not run it without intending to configure that provider account. It configures one guarded decision function and an end-call tool, not a free-form transfer tool. Live call control is authenticated; call recording is disabled in the saved configuration. Vapi may retain provider-side operational records according to its account settings; Ayllo does not persist call audio or conversation transcripts in its database.

Set the printed assistant ID as `VAPI_ASSISTANT_ID` in the Vercel project settings and redeploy. Confirm the outgoing number, webhook bearer credential, voice/model settings and available provider balance in the dashboard. Keep application switches off until the team agrees on the test numbers and is ready to run a real verification/call test.

## Local database and checks

The local database (PGlite) applies `supabase/migrations/` by itself; there is nothing to run by hand.

Run:

    npm run check
    npx tsc --noEmit
    npm run test:voice
    npm run build

The voice tests use fake telephony/verification providers and an isolated in-memory Postgres (PGlite). They do not send SMS or place calls. `npm run test:integration` runs the Python suites against a local server only and continues to verify manual reservations and duplicate-fulfillment protection.

## Remaining live acceptance tests

Verify both agreed phones, opt both accounts into calls, enable the giver's specific item and the recipient's specific need, and switch on test-mode calling. Test clear yes, no, uncertain replies, no answer, giver unavailable, opt-out during ringing, a need fulfilled elsewhere, callback replay, and two competing matches. Confirm the call reaches only the giver's stored verified number and that closing a need blocks a late transfer.

A saved Vapi assistant and provider credentials are configured. The server decision instructions were updated with `scripts/update-voice-contract.mjs`; this script changes instructions only and never places calls or enables calling. End-to-end telephone delivery and carrier behavior still require the agreed real-device tests above. Code regression tests use fake providers.

Before deploying the updated calling code, apply `supabase/migrations/20261205010000_call_attempts.sql` to the production Postgres database. The migration is additive, retains conservative attempt history for legacy jobs, enables row-level security and grants no public Data API access. Local PGlite applies it automatically.

## Primary references

- https://docs.vapi.ai/calls/outbound-calling
- https://docs.vapi.ai/server-url/server-authentication
- https://docs.vapi.ai/server-url/events
- https://docs.vapi.ai/calls/call-features
- https://www.twilio.com/docs/verify/api/verification
- https://www.twilio.com/docs/verify/api/verification-check
