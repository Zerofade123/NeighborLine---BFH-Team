/**
 * Manual live check of the AI layer. It calls the real provider, so it costs a few cents at most.
 *
 *   node --experimental-strip-types scripts/ai-smoke.mjs .env.local
 *
 * It reads the env file given as argument (and only that file, never the shell environment),
 * reports which provider and model are selected, then runs one conversation turn, one request
 * draft and one attribute suggestion (text only) and prints what came back.
 * The API key is never printed.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node --experimental-strip-types scripts/ai-smoke.mjs <env-file>");
  process.exit(2);
}
let env;
try {
  env = parseEnv(readFileSync(resolve(file), "utf8"));
} catch (error) {
  console.error("Could not read " + file + ": " + error.code);
  process.exit(2);
}

let ai, enrichment;
try {
  ai = await import(new URL("../lib/ai/index.ts", import.meta.url).href);
  enrichment = await import(new URL("../lib/community/enrichment.ts", import.meta.url).href);
} catch (error) {
  if (error.code !== "ERR_UNKNOWN_FILE_EXTENSION") throw error;
  console.error("This Node version needs the flag: node --experimental-strip-types scripts/ai-smoke.mjs <env-file>");
  process.exit(2);
}

const present = (name) => (typeof env[name] === "string" && env[name].trim() ? "set" : "not set");
console.log("Env file: " + file);
for (const name of ["AI_ENABLED", "AI_PROVIDER", "AI_MODEL", "AI_MATCHING_ENABLED", "AI_MATCHING_MODEL"]) console.log("  " + name + " = " + (env[name] ?? "(unset)"));
for (const provider of ai.providers) console.log("  " + provider.keyVariable + ": " + present(provider.keyVariable));

const selection = ai.selectProvider(env);
if (!selection) {
  console.error("\nAI is off with this file. Add ANTHROPIC_API_KEY or OPENAI_API_KEY, check that AI_PROVIDER names a provider whose key is set, and that AI_ENABLED and AI_MATCHING_ENABLED are not false.");
  process.exit(1);
}
console.log("\nSelected provider: " + selection.provider.id);
console.log("Selected model:    " + selection.model + (selection.model === selection.provider.defaultModel ? " (default)" : ""));
console.log("Key read from:     " + selection.provider.keyVariable);

// The app functions answer null on any failure, by design. This wrapper shows why, without ever showing the key.
const redact = (text) => String(text).split(selection.apiKey).join("[key]").replace(/\b(sk|key)-[A-Za-z0-9_*\-.]{6,}/g, "[key]").slice(0, 300);
let last = null;
const fetcher = async (url, options) => {
  const started = Date.now();
  last = { status: "no answer", ms: 0, detail: "" };
  try {
    const response = await fetch(url, options);
    last = { status: "HTTP " + response.status, ms: Date.now() - started, detail: "" };
    try {
      const body = await response.clone().json();
      if (!response.ok) last.detail = redact([body?.error?.type, body?.error?.code, body?.error?.message].filter(Boolean).join(": "));
      else if (body?.usage) last.detail = "tokens in " + body.usage.input_tokens + ", out " + body.usage.output_tokens + (body.stop_reason ? ", stop " + body.stop_reason : "");
    } catch {}
    return response;
  } catch (error) {
    last = { status: "request failed", ms: Date.now() - started, detail: redact(error?.name === "TimeoutError" ? "timeout" : error?.cause?.code || error?.message || error) };
    throw error;
  }
};

let failures = 0;
async function check(label, run) {
  last = null;
  const started = Date.now();
  const result = await run();
  const total = Date.now() - started;
  console.log("\n" + label);
  console.log("  " + (last ? last.status + " in " + last.ms + " ms" + (last.detail ? " (" + last.detail + ")" : "") : "no request was sent") + ", " + total + " ms in total");
  if (result === null) {
    failures++;
    console.log("  RESULT: null (the app would fall back to its set questions or the user's own text)");
  } else console.log("  RESULT: " + JSON.stringify(result, null, 2).replace(/\n/g, "\n  "));
}

await check("1. guideRequest: one conversation turn", () =>
  enrichment.guideRequest(env, {
    answer: "I need a small desk for studying",
    question: "How can I help you today?",
    fields: { item: "", details: "", area: "Harlem", pickup: "", name: "Maya" },
    turn: 0,
    history: [],
  }, fetcher));
await check("2. draftRequest: notes turned into a request", () =>
  enrichment.draftRequest(env, "I need a small desk for my room, light wood if possible. I can pick it up on weekends.", fetcher));
await check("3. suggestAttributes: text only, no photo", () =>
  enrichment.suggestAttributes(env, "Grey study chair", "Small grey fabric chair with wooden legs, in good condition.", undefined, fetcher));

console.log(failures ? "\n" + failures + " of 3 checks returned null." : "\nAll 3 checks returned a valid result.");
process.exit(failures ? 1 : 0);
