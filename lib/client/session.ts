/* Session and sign-in endpoints. Contract: docs/rebuild-plan.md, "HTTP contract". */
import { get, post } from "./api.ts";
import type { Ok, Profile, Radius, Session, SignInPayload, SignUpPayload, SignUpResult } from "./types.ts";

/** GET /api/session. Works signed out: `user` is then null. */
export async function getSession(signal?: AbortSignal): Promise<Session> {
  const data = await get<Partial<Session>>("session", signal);
  const user = data.user
    ? {
        name: data.user.name || "Neighbor",
        email: data.user.email || "",
        area: data.user.area || "",
        radius: (Number(data.user.radius) || 0) as Radius,
      }
    : null;
  return { user, aiAvailable: !!data.aiAvailable, naturalVoiceAvailable: !!data.naturalVoiceAvailable, places: Array.isArray(data.places) ? data.places : [] };
}

/** POST /api/auth/sign-in. Throws ApiError with the server's message when the credentials are wrong. */
export function signIn(payload: SignInPayload): Promise<Ok> {
  return post<Ok>("auth/sign-in", payload);
}

/** POST /api/auth/sign-up. When `needsConfirmation` is true, ask the person to open the email link. */
export function signUp(payload: SignUpPayload): Promise<SignUpResult> {
  return post<SignUpResult>("auth/sign-up", payload);
}

/** POST /api/auth/magic-link. Always answers ok, whether or not the account exists. */
export function sendMagicLink(email: string): Promise<Ok> {
  return post<Ok>("auth/magic-link", { email });
}

/** POST /api/auth/sign-out. Call resetClientData() from lib/client/hooks.ts afterwards (signOutAndReset does both). */
export function signOut(): Promise<Ok> {
  return post<Ok>("auth/sign-out", {});
}

/** POST /api/profile: save My area. The server refreshes the matches of every open need. */
export async function saveArea(area: string, radius: Radius): Promise<Profile> {
  const data = await post<{ profile: Profile }>("profile", { area: area.trim(), radius });
  return data.profile;
}

/** Where to send a signed-out person, coming back to `next` after sign-in. */
export function loginHref(next = "/board"): string {
  return "/login?next=" + encodeURIComponent(next);
}
