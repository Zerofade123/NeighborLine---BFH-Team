// OpenAI adapter: the Responses API with strict Structured Outputs. Plain fetch, no SDK.
import { parseStructured } from "./json.ts";
import type { Provider } from "./types.ts";

export const openai: Provider = {
  id: "openai",
  keyVariable: "OPENAI_API_KEY",
  defaultModel: "gpt-4.1-mini",
  legacyModelVariable: "AI_MATCHING_MODEL",
  async complete({ instructions, input, schema, schemaName, image, maxTokens, model, apiKey, fetcher = fetch, timeoutMs = 10000 }) {
    try {
      const response = await fetcher("https://api.openai.com/v1/responses", {
        method: "POST",
        // Never follow a redirect with the key attached, and never wait longer than the timeout.
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
        headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          // The conversation is not kept by the provider.
          store: false,
          max_output_tokens: maxTokens,
          instructions,
          input: image
            ? [{ role: "user", content: [{ type: "input_text", text: input }, { type: "input_image", image_url: image, detail: "low" }] }]
            : input,
          text: { format: { type: "json_schema", name: schemaName, strict: true, schema } },
        }),
      });
      if (!response.ok) return null;
      const body = (await response.json()) as { output?: { content?: { type?: string; text?: string }[] }[] } | null;
      const text = body?.output?.flatMap((item) => item.content || []).filter((part) => part.type === "output_text").map((part) => part.text).join("");
      return parseStructured(text, schema);
    } catch {
      return null;
    }
  },
};
