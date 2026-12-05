/*
  Typed fetch wrapper for the Ayllo HTTP API.
  Same-origin only, JSON in and out. The browser never talks to Supabase or any other host.
  Every failure is an ApiError with a message that is safe to show to the person.
*/

export class ApiError extends Error {
  /** HTTP status, or 0 when the request never reached the server. */
  status: number;
  /** True when the server answered 401: send the person to /login. */
  signIn: boolean;

  constructor(message: string, status = 0, signIn = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.signIn = signIn;
  }
}

export type ApiMethod = "GET" | "POST" | "PATCH";

export interface ApiOptions {
  method?: ApiMethod;
  /** Serialized as JSON. Mutations always send a body, because the server requires JSON. */
  body?: unknown;
  signal?: AbortSignal;
}

/** A replacement transport: fixture mode in development, fakes in tests. */
export type ApiTransport = <T>(path: string, options: ApiOptions) => Promise<T>;

const OFFLINE = "Ayllo could not be reached. Check your connection and try again.";
const NOT_READY = "The service is not ready. Please try again in a moment.";
const NOT_SAVED = "That change could not be saved. Please try again.";

let transport: ApiTransport | null = null;

/** Replace the network with another transport. Pass null to restore fetch. */
export function setApiTransport(next: ApiTransport | null): void {
  transport = next;
}

/** Turn any thrown value into an ApiError the UI can show. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof Error && error.name === "AbortError") return new ApiError("Cancelled.", 0);
  return new ApiError(OFFLINE, 0);
}

async function overNetwork<T>(path: string, options: ApiOptions): Promise<T> {
  const method = options.method ?? "GET";
  const hasBody = method !== "GET";
  let response: Response;
  try {
    response = await fetch("/api/" + path, {
      method,
      cache: "no-store",
      credentials: "same-origin",
      signal: options.signal,
      headers: hasBody ? { "Content-Type": "application/json" } : undefined,
      body: hasBody ? JSON.stringify(options.body ?? {}) : undefined,
    });
  } catch (error) {
    throw toApiError(error);
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new ApiError(NOT_READY, response.status);
  }
  if (!response.ok) {
    const failure = (data ?? {}) as { error?: unknown; signIn?: unknown };
    throw new ApiError(
      typeof failure.error === "string" && failure.error ? failure.error : NOT_SAVED,
      response.status,
      failure.signIn === true || response.status === 401,
    );
  }
  return data as T;
}

/**
 * Call `/api/<path>`. Throws ApiError.
 * In development, fixture mode (see lib/client/fixture-mode.ts) answers from memory instead of the network.
 */
export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  if (transport) return transport<T>(path, options);
  if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
    const { fixtureTransport } = await import("./fixture-mode.ts");
    const fixtures = await fixtureTransport();
    if (fixtures) return fixtures<T>(path, options);
  }
  return overNetwork<T>(path, options);
}

export const get = <T>(path: string, signal?: AbortSignal) => api<T>(path, { signal });
export const post = <T>(path: string, body?: unknown) => api<T>(path, { method: "POST", body });
export const patch = <T>(path: string, body?: unknown) => api<T>(path, { method: "PATCH", body });
