# Provider handoff

The app, backend adapters and fallback behavior are implemented. This repository contains no provider credentials. External delivery and model quality must be verified by the teammate configuring the accounts; fake-provider tests do not establish live delivery.

## Environments

Store values in the **Vercel project's environment variables** (see [Deploy on Vercel](deploy-vercel.md)), not in GitHub Actions or frontend files. A change takes effect on the next deployment. Local development reads the ignored `.env.local` in the checkout root. `.env.example` documents names only.

The browser uses only same-origin API routes. It never receives an API key or Twilio token. Keep real values out of screenshots, issue comments and terminal command arguments.

## Optional AI details

> The AI layer no longer depends on one provider. [AI providers](ai-providers.md) is the current reference for the variables (`AI_PROVIDER`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `AI_MODEL`, `AI_ENABLED`) and for how a request is sent. The notes below describe the earlier OpenAI-only setup, whose variable names are still honored.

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
- Keep `.env.local`, `.env` and runtime credentials ignored. Never copy live settings into `.env.example`.
- Run the local tests before publishing: `npm run check`, `npx tsc --noEmit`, `npm run test:community`, `npm run test:voice`, `npm run test:platform`, and `npm run test:integration`.
- Deploy through Vercel from the reviewed commit. Do not edit applied migrations; add a new file in `supabase/migrations/`.
- Confirm ordinary browsing and matching work with every external provider disabled.

References: [OpenAI vision](https://developers.openai.com/api/docs/guides/images-vision), [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [Twilio Verify](https://www.twilio.com/docs/verify/api).

## Optional request writing

Request an item is text-first and never sends a photo. The existing /api/enrichment action request-draft remains available for optional description rewriting. The current guided UI uses action request-conversation for live follow-up questions when enabled. The same AI_MATCHING_ENABLED, OPENAI_API_KEY and AI_MATCHING_MODEL settings enable this adapter, with the same shared ten-attempt daily allowance and ten-second timeout. The response is strictly an editable title and description. The user must review and explicitly publish. Test a successful draft and provider failure; neither may overwrite newer user edits or invent pickup commitments. Browser dictation is a separate browser capability, not Vapi or an Ayllo API credit feature; it needs its own explicit consent and microphone permission.

## Guided request demo versus live AI

The two request paths share a final summary and explicit publishing control. Talk to Ayllo currently runs a fixed-question demo in the browser. Browser speech can read a question after a click and transcribe a consenting answer. This invokes none of the configured OpenAI, Vapi or Twilio APIs. Do not describe it as a tested adaptive AI conversation. The included live adapter returns the same validated request fields and must preserve user corrections; it never publishes from a vague yes or callback. The local question-answer state is excluded from the publishing payload.

## Enabling the live request conversation later

Keep AI_MATCHING_ENABLED=false for this demo. To enable later, configure a valid server-side OPENAI_API_KEY and supported AI_MATCHING_MODEL, set AI_MATCHING_ENABLED=true, then redeploy. Signed-in users can explicitly agree to start live AI in Talk to Ayllo, or continue with the guided demo. Browser transcription and question read-aloud remain separate optional capabilities. Each live turn shares the ten-attempt daily AI quota; at most eight turns are accepted per conversation. The backend bounds question, answer and field lengths and rejects a summary missing item, neighborhood or first name. Responses use store:false and a ten-second timeout. Provider errors leave the current answer visible and offer the guided demo or typing. No provider callback can publish.

Before describing live voice as working, test real recognition, question playback, the configured model’s follow-ups, user corrections, rate limits, provider failure and summary confirmation on the intended devices. Current automated tests use fake providers and recognizers; no AI credits, texts or calls were used.
