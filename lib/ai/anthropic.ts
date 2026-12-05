// Anthropic adapter: the Messages API with JSON structured outputs. Plain fetch, no SDK.
// Request shape: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
import { parseStructured } from "./json.ts";
import type { Provider } from "./types.ts";

const API_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2026-10-21";

// Current Claude models think before they answer, and that thinking counts toward max_tokens.
// The callers size maxTokens for the visible answer only, so the adapter adds room for thinking.
// Billing follows the tokens actually produced, not this ceiling.
const THINKING_HEADROOM = 1024;

// "low" is the fastest and cheapest effort level: right for short conversational turns and small extractions.
// Claude Haiku 4.5 and Sonnet 4.5 reject the effort parameter, so it is left out for them.
const effortFor = (model: string) => (/claude-(haiku|sonnet)-4-5/.test(model) ? undefined : "low");

/** Turns a `data:image/...;base64,...` URL into a Messages API image block, or null when it is not one. */
function imageBlock(image: string) {
  const data = /^data:(image\/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(image);
  return data ? { type: "image", source: { type: "base64", media_type: data[1], data: data[2] } } : null;
}

export const anthropic: Provider = {
  id: "anthropic",
  keyVariable: "ANTHROPIC_API_KEY",
  // The fast, low-cost Claude model, suited to a spoken conversation. See docs/ai-providers.md.
  defaultModel: "claude-haiku-5-5",
  async complete({ instructions, input, schema, image, maxTokens, model, apiKey, fetcher = fetch, timeoutMs = 10000 }) {
    try {
      const picture = image ? imageBlock(image) : undefined;
      if (image && !picture) return null;
      const effort = effortFor(model);
      const response = await fetcher(API_URL, {
        method: "POST",
        // Never follow a redirect with the key attached, and never wait longer than the timeout.
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
        headers: { "x-api-key": apiKey, "anthropic-version": API_VERSION, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens + THINKING_HEADROOM,
          system: instructions,
          // Claude works best when the image comes before the text.
          messages: [{ role: "user", content: [...(picture ? [picture] : []), { type: "text", text: input }] }],
          output_config: { ...(effort ? { effort } : {}), format: { type: "json_schema", schema } },
        }),
      });
      if (!response.ok) return null;
      const body = (await response.json()) as { stop_reason?: string; content?: { type?: string; text?: string }[] } | null;
      // A refusal or a truncated answer is not guaranteed to fit the schema.
      if (body?.stop_reason === "refusal" || body?.stop_reason === "max_tokens") return null;
      // The reply can start with thinking blocks: read the text blocks by type, never by position.
      const text = Array.isArray(body?.content) ? body.content.filter((block) => block?.type === "text").map((block) => block.text).join("") : "";
      return parseStructured(text, schema);
    } catch {
      return null;
    }
  },
};
