// The provider contract: given instructions, an input and a JSON schema, return the parsed JSON or null.
// Nothing in this folder depends on a hosting platform or on a vendor SDK: plain fetch only.

/** Environment variables read by the AI layer. All optional: without a key, AI is off. */
export type AiEnvironment = {
  AYLLO_CONVERSATION_DAILY_LIMIT?: string;
  /** "false" turns every AI feature off, whatever keys are present. */
  AI_ENABLED?: string;
  /** "anthropic" or "openai". Unset: the first provider whose key is present, Anthropic first. */
  AI_PROVIDER?: string;
  /** Overrides the default model of the selected provider. */
  AI_MODEL?: string;
  ANTHROPIC_API_KEY?: string;
  OPENAI_API_KEY?: string;
  /** Legacy switch: "false" still turns AI off. */
  AI_MATCHING_ENABLED?: string;
  /** Legacy model name, used only when OpenAI is the selected provider. */
  AI_MATCHING_MODEL?: string;
};

export type JsonSchema = Record<string, unknown>;

export type CompletionRequest = {
  /** System instructions for the model. */
  instructions: string;
  /** The user content, as text (the callers send JSON text). */
  input: string;
  /** JSON schema of the answer. Every object needs `required` and `additionalProperties: false`. */
  schema: JsonSchema;
  /** Short name of the schema, for providers that ask for one. */
  schemaName: string;
  /** Optional picture: a `data:image/...;base64,...` URL. */
  image?: string;
  /** Ceiling for the visible answer, in tokens. */
  maxTokens: number;
  model: string;
  apiKey: string;
  /** Injectable for tests. */
  fetcher?: typeof fetch;
  /** Defaults to 10 seconds. */
  timeoutMs?: number;
};

export type Provider = {
  /** The value of AI_PROVIDER that selects this provider. */
  id: string;
  /** Name of the environment variable that holds its API key. */
  keyVariable: string;
  defaultModel: string;
  /** Optional older variable that may still carry the model name. */
  legacyModelVariable?: string;
  /** Returns the parsed JSON object, or null on any failure (HTTP error, timeout, invalid or off-schema JSON). */
  complete(request: CompletionRequest): Promise<unknown | null>;
};
