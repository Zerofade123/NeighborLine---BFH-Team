# Provider handoff

The app, backend adapters and fallback behavior are implemented. This repository contains no provider credentials. External delivery and model quality must be verified by the teammate configuring the accounts; fake-provider tests do not establish live delivery.

## Environments

For the existing public Site, store values in **Sites encrypted runtime environment variables**, not GitHub Actions, frontend files or `.openai/hosting.json`. Runtime changes require redeploying a saved version to apply the new environment revision. The Site project ID is already in `.openai/hosting.json`; preserve it and its public URL. Local development reads ignored `.dev.vars` in the checkout root. `.env.example` documents names only.

The browser uses only same-origin API routes. It never receives an API key or Twilio token. Keep real values out of screenshots, issue comments and terminal command arguments.

## Optional AI details

| Variable | Value |
| --- | --- |
| `AI_MATCHING_ENABLED` | `false` by default; explicitly set `true` after adding a valid key |
| `OPENAI_API_KEY` | Project-scoped server secret |
| `AI_MATCHING_MODEL` | `gpt-4.1-mini` default; use an account-supported vision model with Structured Outputs |

If configuring through Codex, use the OpenAI Developers key-setup flow. Give that account a small project budget and monitor its usage. No AI requests run during build, page rendering, match polling or posting. Only a signed-in user's explicit **Suggest details with AI** click sends the title, description and cover photo to the server, after the UI explains that transfer. The backend permits at most ten attempts per account per UTC day, has a ten-second timeout, disables response storage with `store:false`, and validates every returned field. Provider-side policies still apply.

The provider request is `POST https://api.openai.com/v1/responses`. Photos use an inline JPEG input, so private bucket credentials are never shared. Suggestions are editable and must be checked before publication; unknown values remain blank. Invalid output, timeout, refusal and rate limiting preserve manual entry and deterministic text matching. AI never chooses a recipient, approves a request, places a call or certifies item safety.

Acceptance: enable the secret and switch in a test deployment; suggest details for a chair; check the object/color suggestions and correct one; publish; verify the stored confirmed attributes and match reason. Then exercise invalid credentials and a rate limit to verify the fallback. Do not describe this as live AI until these tests pass.

## Verification and optional calls

Follow [Twilio verification](twilio-verification.md) first. Verification does not require Vapi and does not turn on calls. `VOICE_CALLS_ENABLED` stays `false` throughout this release. [Voice setup](voice-setup.md) documents the separate Vapi assistant, outgoing number, authenticated webhook, encryption key, call opt-ins and real-device acceptance tests.

Calls must remain test-only until queue recovery and operational quiet hours are addressed. The current call queue has no independent scheduler. In-app match creation is awaited during relevant mutations; it does not depend on a periodic call dispatcher. If a match write temporarily fails after a listing is saved, **My matches > Check again** safely regenerates candidates without duplicating alerts.

## Handoff checks

- Preserve the phone encryption key; replacing it requires migrating encrypted numbers.
- Keep `.dev.vars`, `.env` and runtime credentials ignored. Never copy live settings into `.env.example`.
- Run the local tests before publishing: `npm run check`, `npx tsc --noEmit`, `npm run test:community`, `npm run test:voice`, and both Python local integration suites.
- Build with the maintained Sites helper and deploy the exact saved source version. Do not edit applied migrations.
- Confirm ordinary browsing and matching work with every external provider disabled.

References: [OpenAI vision](https://developers.openai.com/api/docs/guides/images-vision), [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [Twilio Verify](https://www.twilio.com/docs/verify/api).

## Optional request writing

Request an item is text-first and never sends a photo. In the request form, Help write my request invokes the existing /api/enrichment backend with action request-draft. The same AI_MATCHING_ENABLED, OPENAI_API_KEY and AI_MATCHING_MODEL settings enable this adapter, with the same shared ten-attempt daily allowance and ten-second timeout. The response is strictly an editable title and description. The user must review and explicitly publish. Test a successful draft and provider failure; neither may overwrite newer user edits or invent pickup commitments. Browser dictation is a separate browser capability, not Vapi or an Ayllo API credit feature; it needs its own explicit consent and microphone permission.
