// Identity for Ayllo: Supabase Auth (email + password, magic link) with the session kept in
// cookies by @supabase/ssr. The browser never talks to Supabase and never holds a key: it calls
// /api/auth/* and /auth/confirm, which are implemented here.
//
// Development and tests: with AYLLO_DEV_AUTH=true, and never on Vercel or in production, the
// headers x-dev-user-id, x-dev-user-email and x-dev-user-name (percent-encoded) define the user.
import { appOrigin, env, isProduction, type Env } from "./env.ts";
import { requestOrigin, sameOrigin } from "./origin.ts";

export type User = { userId: string; email: string; fullName: string | null; displayName: string };

// ---------------------------------------------------------------------------------------------
// Development identity
// ---------------------------------------------------------------------------------------------
export const DEV_COOKIE = "ayllo_dev_user";
export function devAuthEnabled(e: Env = env): boolean { return e.AYLLO_DEV_AUTH === "true" && !isProduction(e); }

function decode(value: string | null | undefined): string {
  if (!value) return "";
  try { return decodeURIComponent(value).trim(); } catch { return ""; }
}
function devIdentity(id: string, email: string, name: string): User | null {
  if (!id || id.length > 100 || /[\s<>]/.test(id)) return null;
  const mail = email && email.length <= 254 && !/[\s<>]/.test(email) ? email : id + "@dev.ayllo.test";
  const fullName = name && name.length <= 80 && !/[\r\n<>]/.test(name) ? name : null;
  return { userId: id, email: mail, fullName, displayName: fullName || mail.split("@")[0] };
}
/** The user named by the x-dev-user-* headers, when development sign-in is allowed. */
export function devUserFromHeaders(headers: Headers, e: Env = env): User | null {
  if (!devAuthEnabled(e)) return null;
  return devIdentity((headers.get("x-dev-user-id") || "").trim(), (headers.get("x-dev-user-email") || "").trim(), decode(headers.get("x-dev-user-name")));
}
/** The user saved by the development sign-in panel of /login, when development sign-in is allowed. */
export function devUserFromCookie(value: string | undefined, e: Env = env): User | null {
  if (!devAuthEnabled(e) || !value) return null;
  try {
    const saved = JSON.parse(decodeURIComponent(value));
    return devIdentity(String(saved.id || ""), String(saved.email || ""), String(saved.name || ""));
  } catch { return null; }
}

// ---------------------------------------------------------------------------------------------
// Supabase session
// ---------------------------------------------------------------------------------------------
export function authConfigured(e: Env = env): boolean { return !!e.NEXT_PUBLIC_SUPABASE_URL && !!e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; }

/**
 * Builds the user from verified JWT claims. The name comes from user_metadata, which the user
 * can edit: it is for display only and must never be used to decide what someone may do.
 */
export function userFromClaims(claims: Record<string, any> | null | undefined): User | null {
  if (!claims || typeof claims.sub !== "string" || !claims.sub || claims.is_anonymous === true) return null;
  const email = typeof claims.email === "string" ? claims.email.trim() : "";
  if (!email) return null;
  const raw = claims.user_metadata && typeof claims.user_metadata.name === "string" ? claims.user_metadata.name.replace(/[\r\n<>]/g, " ").trim().slice(0, 80) : "";
  const fullName = raw || null;
  return { userId: claims.sub, email, fullName, displayName: fullName || email.split("@")[0] };
}

// The part of the Supabase client used here. Tests pass a fake with the same methods.
type AuthFailure = { code?: string; status?: number; message?: string; name?: string } | null;
export interface AuthClient {
  auth: {
    signUp(credentials: { email: string; password: string; options?: { data?: Record<string, unknown>; emailRedirectTo?: string } }): Promise<{ data: { user?: unknown; session?: unknown } | null; error: AuthFailure }>;
    signInWithPassword(credentials: { email: string; password: string }): Promise<{ data: { session?: unknown } | null; error: AuthFailure }>;
    signInWithOtp(credentials: { email: string; options?: { emailRedirectTo?: string; shouldCreateUser?: boolean } }): Promise<{ error: AuthFailure }>;
    signOut(options?: { scope?: "global" | "local" | "others" }): Promise<{ error: AuthFailure }>;
    verifyOtp(params: { type: any; token_hash: string }): Promise<{ error: AuthFailure }>;
    exchangeCodeForSession(code: string): Promise<{ error: AuthFailure }>;
  };
}

/**
 * A Supabase client bound to this request's cookies. Session cookies it sets (sign-in, token
 * refresh) go to the response; the cache headers it asks for are copied into `responseHeaders`.
 */
async function sessionClient(responseHeaders?: Headers) {
  const [{ createServerClient }, { cookies }] = await Promise.all([import("@supabase/ssr"), import("next/headers")]);
  const store = await cookies();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll() { return store.getAll(); },
      setAll(list, headers) {
        try { for (const { name, value, options } of list) store.set(name, value, options); }
        catch { /* Server Components cannot write cookies. proxy.ts refreshes the session before they render. */ }
        if (responseHeaders) for (const [key, value] of Object.entries(headers || {})) responseHeaders.set(key, value);
      },
    },
  });
}

/** The signed-in person for the current request, or null. Verifies the session token; never trusts the cookie as is. */
export async function getUser(): Promise<User | null> {
  const { cookies, headers } = await import("next/headers");
  const store = await cookies();
  if (devAuthEnabled()) {
    const dev = devUserFromHeaders(await headers()) || devUserFromCookie(store.get(DEV_COOKIE)?.value);
    if (dev) return dev;
  }
  if (!authConfigured() || !store.getAll().some(cookie => cookie.name.startsWith("sb-"))) return null;
  try {
    const { data, error } = await (await sessionClient()).auth.getClaims();
    return error || !data ? null : userFromClaims(data.claims);
  } catch { return null; }
}

// ---------------------------------------------------------------------------------------------
// Redirect safety
// ---------------------------------------------------------------------------------------------
/**
 * Returns a same-origin path to continue to after sign-in, or "/" for anything else:
 * other sites, protocol-relative URLs, backslash tricks, and the auth endpoints themselves.
 * `origin` lets an absolute URL of this app (what Supabase puts in {{ .RedirectTo }}) through as its path.
 */
export function safeNextPath(value: unknown, origin = "", depth = 0): string {
  if (typeof value !== "string" || !value || value.length > 2000 || /[\\\u0000-\u001f]/.test(value)) return "/";
  const base = "https://ayllo.invalid";
  let url: URL;
  try { url = new URL(value, base); } catch { return "/"; }
  const own = url.origin === base ? value.startsWith("/") && !value.startsWith("//") : !!origin && url.origin === origin;
  if (!own) return "/";
  if (url.pathname === "/auth/confirm") return depth < 2 ? safeNextPath(url.searchParams.get("next"), origin, depth + 1) : "/";
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("//")) return "/";
  return url.pathname + url.search + url.hash;
}

// ---------------------------------------------------------------------------------------------
// /api/auth/*
// ---------------------------------------------------------------------------------------------
const json = (data: unknown, status = 200, headers?: Headers) => {
  const response = Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
  headers?.forEach((value, key) => { if (key !== "cache-control") response.headers.set(key, value); });
  return response;
};
const emailOf = (value: unknown) => typeof value === "string" && value.trim().length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value.trim()) ? value.trim().toLowerCase() : null;
const nameOf = (value: unknown) => typeof value === "string" && value.trim().length >= 1 && value.trim().length <= 50 && !/[\r\n<>]/.test(value) ? value.trim() : null;
const passwordOf = (value: unknown) => typeof value === "string" && value.length >= 8 && value.length <= 72 ? value : null;

/** Turns a Supabase Auth error into a status and a sentence a person can act on. Provider text is never forwarded. */
export function authFailure(error: AuthFailure): { status: number; message: string } {
  const code = error?.code || "";
  if (code === "invalid_credentials") return { status: 401, message: "That email and password do not match. Check them, or ask for a sign-in link instead." };
  if (code === "email_not_confirmed") return { status: 403, message: "Confirm your email first: open the link we sent you, then sign in." };
  if (code === "user_already_exists" || code === "email_exists") return { status: 409, message: "An account with this email already exists. Sign in instead." };
  if (code === "weak_password") return { status: 400, message: "Choose a stronger password: at least 8 characters, and not a common one." };
  if (code === "email_address_invalid" || code === "validation_failed") return { status: 400, message: "Enter a valid email address." };
  if (code === "over_email_send_rate_limit") return { status: 429, message: "Too many emails were requested. Wait a few minutes, then try again." };
  if (code === "over_request_rate_limit" || error?.status === 429) return { status: 429, message: "Too many attempts. Wait a few minutes, then try again." };
  if (code === "email_address_not_authorized") return { status: 503, message: "Email delivery is not set up for this address yet. Use a password to sign in or create your account." };
  if (code === "signup_disabled" || code === "email_provider_disabled") return { status: 403, message: "New accounts are not open right now." };
  if (code === "user_banned") return { status: 403, message: "This account cannot sign in." };
  return { status: 502, message: "Sign-in is unavailable right now. Please try again in a moment." };
}

export type AuthDeps = { client?: AuthClient; env?: Env; setDevCookie?: (value: string | null) => Promise<void> };

async function writeDevCookie(value: string | null): Promise<void> {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  if (value === null) store.delete(DEV_COOKIE);
  else store.set(DEV_COOKIE, value, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
}

/**
 * POST /api/auth/<action>: sign-up, sign-in, magic-link, sign-out (and dev-sign-in when
 * development sign-in is allowed). Same rules as every mutating request: same-origin and JSON.
 */
export async function authApi(request: Request, action: string, payload: Record<string, any> | null | undefined, deps: AuthDeps = {}): Promise<Response> {
  const e = deps.env || env, data = payload && typeof payload === "object" ? payload : {};
  if (request.method !== "POST") return json({ error: "Not found." }, 404);
  if (!sameOrigin(request)) return json({ error: "Please submit this action from Ayllo." }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return json({ error: "Use JSON for this request." }, 415);
  const setDevCookie = deps.setDevCookie || writeDevCookie;

  if (action === "dev-sign-in") {
    if (!devAuthEnabled(e)) return json({ error: "Not found." }, 404);
    const user = devIdentity(String(data.id || "").trim(), String(data.email || "").trim(), String(data.name || "").trim());
    if (!user) return json({ error: "Choose a development user." }, 400);
    await setDevCookie(encodeURIComponent(JSON.stringify({ id: user.userId, email: user.email, name: user.fullName || "" })));
    return json({ ok: true });
  }

  const responseHeaders = new Headers();
  const configured = !!deps.client || authConfigured(e);
  if (action === "sign-out") {
    if (devAuthEnabled(e)) await setDevCookie(null);
    if (configured) {
      // "local" ends this browser's session only; a phone signed in elsewhere stays signed in.
      try { await (deps.client || await sessionClient(responseHeaders) as unknown as AuthClient).auth.signOut({ scope: "local" }); }
      catch { /* The cookies are cleared either way. */ }
    }
    return json({ ok: true }, 200, responseHeaders);
  }
  if (!["sign-up", "sign-in", "magic-link"].includes(action)) return json({ error: "Not found." }, 404);
  if (!configured) return json({ error: "Sign-in is not connected yet. Add the Supabase settings and try again." }, 503);

  const email = emailOf(data.email);
  if (!email) return json({ error: "Enter a valid email address." }, 400);
  // Email links come back to /auth/confirm on this app, then continue to the page the person wanted.
  const confirmUrl = (appOrigin(e) || requestOrigin(request)) + "/auth/confirm?next=" + encodeURIComponent(safeNextPath(data.next));

  try {
    const client: AuthClient = deps.client || await sessionClient(responseHeaders) as unknown as AuthClient;
    if (action === "sign-in") {
      if (typeof data.password !== "string" || !data.password || data.password.length > 72) return json({ error: "Enter your password." }, 400);
      const { error } = await client.auth.signInWithPassword({ email, password: data.password });
      if (error) { const failure = authFailure(error); return json({ error: failure.message }, failure.status); }
      return json({ ok: true }, 200, responseHeaders);
    }
    if (action === "sign-up") {
      const name = nameOf(data.name), password = passwordOf(data.password);
      if (!name) return json({ error: "Add your first name (50 characters at most)." }, 400);
      if (!password) return json({ error: "Choose a password of at least 8 characters." }, 400);
      const result = await client.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: confirmUrl } });
      if (result.error) { const failure = authFailure(result.error); return json({ error: failure.message }, failure.status); }
      // With "Confirm email" on, there is no session yet: the person must open the emailed link.
      return json({ ok: true, needsConfirmation: !result.data?.session }, 200, responseHeaders);
    }
    // Magic link. The answer never depends on whether the address already has an account:
    // Supabase creates one when needed, and every provider answer except "slow down" and
    // "this project cannot email that address" is reported as sent.
    const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: confirmUrl, shouldCreateUser: true } });
    if (error) {
      const failure = authFailure(error);
      if (failure.status === 429 || error.code === "email_address_not_authorized") return json({ error: failure.message }, failure.status);
      console.error("Ayllo magic link was not confirmed by the provider", error.code || error.status || "unknown");
    }
    return json({ ok: true }, 200, responseHeaders);
  } catch {
    return json({ error: "Sign-in is unavailable right now. Please try again in a moment." }, 503);
  }
}

// ---------------------------------------------------------------------------------------------
// GET /auth/confirm
// ---------------------------------------------------------------------------------------------
const linkTypes = ["email", "signup", "magiclink", "recovery", "invite", "email_change"];

/**
 * Verifies an emailed link, starts the session and redirects to `next` (same-origin paths only).
 * Accepts both link styles Supabase can send:
 *   ?token_hash=...&type=...   the custom email template (works from any device)
 *   ?code=...                  the default template with the PKCE flow (same browser that asked)
 */
export async function confirmEmail(request: Request, deps: AuthDeps = {}): Promise<Response> {
  const e = deps.env || env, url = new URL(request.url);
  const next = safeNextPath(url.searchParams.get("next"), appOrigin(e) || requestOrigin(request));
  const responseHeaders = new Headers({ "Cache-Control": "private, no-store" });
  // A relative Location keeps the browser on the host it used, whatever the server calls itself internally.
  const go = (path: string) => { responseHeaders.set("Location", path); return new Response(null, { status: 303, headers: responseHeaders }); };
  const failed = (reason: string) => go("/login?error=" + reason + (next !== "/" ? "&next=" + encodeURIComponent(next) : ""));
  const tokenHash = url.searchParams.get("token_hash"), type = url.searchParams.get("type"), code = url.searchParams.get("code");
  if (!deps.client && !authConfigured(e)) return failed("unavailable");
  try {
    const client: AuthClient = deps.client || await sessionClient(responseHeaders) as unknown as AuthClient;
    if (tokenHash && tokenHash.length <= 500 && type && linkTypes.includes(type)) {
      const { error } = await client.auth.verifyOtp({ type, token_hash: tokenHash });
      return error ? failed("link") : go(next);
    }
    if (code && code.length <= 500) {
      const { error } = await client.auth.exchangeCodeForSession(code);
      return error ? failed("link") : go(next);
    }
    return failed("link");
  } catch { return failed("unavailable"); }
}

// ---------------------------------------------------------------------------------------------
// Session refresh for pages (called from proxy.ts)
// ---------------------------------------------------------------------------------------------
type ProxyRequest = Request & { cookies: { getAll(): { name: string; value: string }[]; set(name: string, value: string): void } };
/**
 * Refreshes an expiring session before a page renders, so Server Components (which cannot write
 * cookies) always see a valid one. Returns the response the proxy must return.
 */
export async function refreshSession(request: ProxyRequest): Promise<Response> {
  const { NextResponse } = await import("next/server");
  let response = NextResponse.next({ request });
  if (!authConfigured() || !request.cookies.getAll().some(cookie => cookie.name.startsWith("sb-"))) return response;
  try {
    const { createServerClient } = await import("@supabase/ssr");
    const client = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(list, headers) {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
          for (const [key, value] of Object.entries(headers || {})) response.headers.set(key, value);
        },
      },
    });
    await client.auth.getClaims();
  } catch { /* A page still renders signed out if the Auth server cannot be reached. */ }
  return response;
}
