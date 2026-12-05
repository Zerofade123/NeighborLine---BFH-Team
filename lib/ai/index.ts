// Provider selection for every AI feature. To add a provider: one adapter file, plus one line in `providers`.
import { anthropic } from "./anthropic.ts";
import { openai } from "./openai.ts";
import type { AiEnvironment, CompletionRequest, Provider } from "./types.ts";

export type { AiEnvironment, CompletionRequest, JsonSchema, Provider } from "./types.ts";

// The order is the priority when AI_PROVIDER is unset: the first provider whose key is present wins.
export const providers: Provider[] = [anthropic, openai];

export type Selection = { provider: Provider; model: string; apiKey: string };

const read = (env: AiEnvironment, name: string) => {
  const value = (env as Record<string, unknown>)[name];
  return typeof value === "string" ? value.trim() : "";
};
const switchedOff = (value: string) => ["false", "0", "off", "no"].includes(value.toLowerCase());

/**
 * The one place that decides which provider, model and key serve the AI features.
 * Returns null when AI is off: switched off, no key, or AI_PROVIDER names a provider without a key.
 */
export function selectProvider(env: AiEnvironment): Selection | null {
  if (switchedOff(read(env, "AI_ENABLED")) || switchedOff(read(env, "AI_MATCHING_ENABLED"))) return null;
  const wanted = read(env, "AI_PROVIDER").toLowerCase();
  // An explicit choice is never replaced by another provider: no key for it means AI is off.
  const candidates = wanted ? providers.filter((provider) => provider.id === wanted) : providers;
  const provider = candidates.find((candidate) => read(env, candidate.keyVariable));
  if (!provider) return null;
  const model = read(env, "AI_MODEL") || (provider.legacyModelVariable ? read(env, provider.legacyModelVariable) : "") || provider.defaultModel;
  return { provider, model, apiKey: read(env, provider.keyVariable) };
}

/** Runs one structured request on the selected provider. Null when AI is off or the provider fails. */
export async function complete(env: AiEnvironment, request: Omit<CompletionRequest, "model" | "apiKey">): Promise<unknown | null> {
  const selection = selectProvider(env);
  if (!selection) return null;
  return selection.provider.complete({ ...request, model: selection.model, apiKey: selection.apiKey });
}
