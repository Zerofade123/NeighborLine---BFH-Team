# AI providers

Ayllo's three AI features (the Talk to Ayllo conversation, the request draft, and the attribute suggestions on a listing) do not depend on one AI company. You pick the provider with an environment variable. Anthropic (Claude) and OpenAI are supported today.

Without any key the app still works: the conversation uses its set questions and people type their own text.

## Pick a provider and a model

Set these in `.env.local` for local work and in the Vercel project settings for production. Never in a tracked file.

| Variable | Values | Role |
|---|---|---|
| `AI_PROVIDER` | `anthropic` or `openai` | Which provider answers. Optional. |
| `ANTHROPIC_API_KEY` | secret | Key for Anthropic. |
| `OPENAI_API_KEY` | secret | Key for OpenAI. |
| `AI_MODEL` | a model id of the selected provider | Optional. Replaces the default model. |
| `AI_ENABLED` | `false` | Optional. Turns every AI feature off, whatever keys are set. |
| `AI_MATCHING_ENABLED` | `false` | Legacy switch. `false` still turns AI off. |
| `AI_MATCHING_MODEL` | an OpenAI model id | Legacy. Still sets the model when OpenAI is selected and `AI_MODEL` is unset. |

The rules, all in one function (`selectProvider` in `lib/ai/index.ts`):

1. `AI_ENABLED=false` or `AI_MATCHING_ENABLED=false` means AI is off.
2. If `AI_PROVIDER` is set, that provider is used, and only that one. If its key is missing, or the name is unknown, AI is off. Ayllo never sends people's words to a provider you did not choose.
3. If `AI_PROVIDER` is unset, the first provider whose key is present is used: Anthropic first, then OpenAI.
4. The model is `AI_MODEL`, else (OpenAI only) `AI_MATCHING_MODEL`, else the provider's default.

Examples:

```
# Claude with the default model
ANTHROPIC_API_KEY=...

# Both keys present, OpenAI on purpose
AI_PROVIDER=openai
ANTHROPIC_API_KEY=...
OPENAI_API_KEY=...

# Claude with a stronger model
AI_PROVIDER=anthropic
AI_MODEL=claude-sonnet-5-5
ANTHROPIC_API_KEY=...

# The old setup still works unchanged
AI_MATCHING_ENABLED=true
AI_MATCHING_MODEL=gpt-4.1-mini
OPENAI_API_KEY=...
```

Two things to know:

- A key alone now turns AI on. Before, `AI_MATCHING_ENABLED=true` was also required. To keep AI off while a key is present, set `AI_ENABLED=false`.
- `AI_MODEL` is passed as is to the selected provider. When you set it, set `AI_PROVIDER` too, so a model id never reaches the wrong provider. A wrong id does not break the app: the provider refuses the request and people get the non-AI path.

## Default models

| Provider | Default | Why |
|---|---|---|
| Anthropic | `claude-haiku-5-5` | The fast, low-cost Claude model, made for latency-sensitive work. Talk to Ayllo is a spoken conversation: each turn has to come back within a few seconds, and the server gives up after 10. The task itself is small (fill five fields, ask one short question), so speed matters more than depth. It supports JSON structured outputs and image input, which the three features need. |
| OpenAI | `gpt-4.1-mini` | The model the app already used. |

The Anthropic adapter also asks for `effort: "low"`, the fastest and cheapest setting, which fits short conversational turns.

To change the model, set `AI_MODEL`. For Claude, `claude-sonnet-5-5` or `claude-opus-5-5` give more careful answers at a higher price and a longer wait. To change a default for everyone, edit `defaultModel` in `lib/ai/anthropic.ts` or `lib/ai/openai.ts`.

Note on OpenAI: on 2026-12-05 OpenAI's model page marks `gpt-4.1-mini` as deprecated and points to GPT-5 mini. It still answered in the live check that day. Plan to move the OpenAI default, and run the smoke script after any change.

## What the layer guarantees

Each adapter does one thing: given instructions, an input and a JSON schema, return the parsed JSON object, or `null`. It returns `null` on any failure: an HTTP error, a redirect, no answer within 10 seconds, text that is not JSON, JSON that does not fit the schema, and for Claude a refusal or an answer cut off by the token limit.

The prompts and every rule on the replies stay in `lib/community/enrichment.ts` and apply to all providers alike: the length limits, the protection of the neighborhood and name that come from the profile, the rule that stops the conversation once the summary is complete, and the validation of attributes. The API layer keeps its own rules too: consent, the prohibited items list, and 10 AI calls per user per day.

What leaves the server: the person's answers and the conversation history, the notes for a draft, and for attribute suggestions the title, the description and the cover photo. The OpenAI adapter sends `store: false`. Keys are sent only in the provider's auth header.

## Cost and latency

Measured on 2026-12-05 with the smoke script, OpenAI, `gpt-4.1-mini`, one run from a laptop:

| Call | Wait | Tokens in / out | Cost at list price |
|---|---|---|---|
| Conversation turn (first turn) | 2.7 s | 721 / 43 | about $0.0004 |
| Request draft | 1.5 s | 196 / 61 | about $0.0002 |
| Attribute suggestion, no photo | 1.2 s | 238 / 25 | about $0.0001 |

List prices checked the same day, per million tokens: `gpt-4.1-mini` $0.40 in and $1.60 out; `claude-haiku-5-5` $0.10 in and $0.50 out (for prompts up to 100,000 tokens, far above what Ayllo sends).

- The 10 calls per user per day cap bounds the spend: at the measured rate, a person who uses all ten costs less than one cent a day. Later turns carry the history, so they read more tokens than the first.
- Claude has not been measured yet: there is no Anthropic key. Its per-token list price is lower, but Claude counts tokens differently and its thinking is billed as output, so compare with the token counts the smoke script prints, not with the price table alone.
- Claude models think before they answer and that thinking counts toward the token ceiling. The adapter therefore adds 1,024 tokens of room on top of the ceiling each feature asks for. You pay for the tokens produced, not for the ceiling.
- With Claude, the first request for each new answer schema can be slower, because the provider prepares the schema once and then keeps it for 24 hours. A first call right after a deploy may take longer than usual.
- If measured Claude turns are too slow for a spoken conversation, the next lever is to turn thinking off for the default model: add `thinking: { type: "disabled" }` to the request body in `lib/ai/anthropic.ts`. `claude-haiku-5-5` accepts it at low effort. `claude-opus-5-5` and `claude-sonnet-5-5` reject it, so only do this if the model stays a Haiku. Measure before and after.
- A photo adds input tokens on both providers. The OpenAI adapter asks for low image detail.

## Check it live: the smoke script

```
export PATH="$HOME/.nvm/versions/node/v22.23.5/bin:$PATH"
node --experimental-strip-types scripts/ai-smoke.mjs .env.local
```

The script reads the env file you give it, and only that file (not your shell environment). It prints the selected provider and model and the name of the variable the key came from, never the key. Then it runs one conversation turn, one request draft and one attribute suggestion (text only) against the real provider, and prints each result with the HTTP status, the wait and the token counts. A failed call shows the provider's error type. The exit code is 0 when all three calls return a valid result.

One run costs well under one cent. To try Claude, add `ANTHROPIC_API_KEY` to the file and run it again: Anthropic comes first when both keys are present.

## Tests

```
node --experimental-strip-types --test tests/ai.test.ts
npm run test:community
```

`tests/ai.test.ts` runs without network. It covers the selection rules including the legacy variables, the exact request each adapter sends, the handling of every failure, and the three features end to end on both providers with the same limits.

## Add a third provider

One file plus one line.

1. Create `lib/ai/<name>.ts` that exports a `Provider` (see `lib/ai/types.ts`): an `id` (the value of `AI_PROVIDER`), the `keyVariable` that holds its key, a `defaultModel`, and `complete(request)`. Copy `lib/ai/openai.ts` as a starting point. Keep the same habits: plain `fetch` through the injected `fetcher`, `redirect: "manual"`, `AbortSignal.timeout(timeoutMs)`, the provider's strict JSON schema mode, `parseStructured(text, schema)` on the answer, and `null` on any failure. Send `request.image` (a `data:image/jpeg;base64,...` URL) in the provider's image format.
2. Add it to the `providers` list in `lib/ai/index.ts`. Its place in the list is its priority when `AI_PROVIDER` is unset.

Then add tests for its request shape in `tests/ai.test.ts` (adding an entry to the `kinds` list runs the three features on it), document its key in `.env.example`, and run the smoke script. Optionally add the key name to `AiEnvironment` in `lib/ai/types.ts` for editor completion.

No SDK and no new dependency: the adapters are small because each one is a single HTTP request.
