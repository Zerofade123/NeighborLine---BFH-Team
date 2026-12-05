/*
  Phone and call settings. Shapes: lib/voice/api.ts.
  Calls are optional and off by default. Nothing here places a call or sends a text by itself,
  except startVerification, which sends one verification text when the service is connected:
  never call it from tests, the gallery or fixtures.
*/
import { get, patch, post } from "./api.ts";
import type {
  CallJobsResult,
  Ok,
  PhonePreferencesPayload,
  PhoneProfileResult,
  VerificationPayload,
  VerificationResult,
} from "./types.ts";
import { hideTestData } from "./visible.ts";

/** GET /api/voice/profile: service status plus the person's masked number and consents. */
export function getPhoneProfile(signal?: AbortSignal): Promise<PhoneProfileResult> {
  return get<PhoneProfileResult>("voice/profile", signal);
}

/** PATCH /api/voice/profile: save the first name and the three call toggles. */
export function savePhonePreferences(payload: PhonePreferencesPayload): Promise<Ok> {
  return patch<Ok>("voice/profile", payload);
}

/** POST /api/voice/verification: send one verification text (or trust a team test number in demo mode). */
export function startVerification(payload: Omit<VerificationPayload, "verificationConsent">): Promise<VerificationResult> {
  return post<VerificationResult>("voice/verification", { ...payload, verificationConsent: true });
}

/** POST /api/voice/verification-check: confirm the code from the text message. */
export function checkVerification(code: string): Promise<Ok & { message?: string }> {
  return post<Ok & { message?: string }>("voice/verification-check", { code: code.trim() });
}

/** POST /api/voice/remove-number: delete the stored number and pause calls. */
export function removePhoneNumber(): Promise<Ok> {
  return post<Ok>("voice/remove-number", {});
}

/** GET /api/voice/jobs: call history, newest first. */
export async function listCallJobs(signal?: AbortSignal): Promise<CallJobsResult> {
  const data = await get<CallJobsResult>("voice/jobs", signal);
  return { ...data, jobs: hideTestData(data.jobs) };
}

/** POST /api/voice/retry: ask for one more attempt after a failed or unanswered call. */
export function retryCall(jobId: string): Promise<Ok> {
  return post<Ok>("voice/retry", { jobId });
}

/** True when the person can turn on calls for a need (role "recipient") or an item (role "giver"). */
export function canUseCalls(result: PhoneProfileResult | null | undefined, role: "giver" | "recipient"): boolean {
  const profile = result?.profile;
  return !!result?.config.enabled && !!profile?.verified && !profile.paused && (role === "giver" ? profile.giverConsent : profile.recipientConsent);
}
