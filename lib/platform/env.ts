// Typed view of the server environment. Everything hosting-specific reads its settings here.
// Secrets live in .env.local (ignored by Git) and in the Vercel project settings.

export interface Env {
  // Supabase
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  DATABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  APP_URL?: string;
  // AI (read by lib/community/enrichment.ts and lib/ai)
  AI_PROVIDER?: string;
  AI_MODEL?: string;
  AYLLO_CONVERSATION_DAILY_LIMIT?: string;
  AYLLO_SPEECH_ENABLED?: string;
  AYLLO_SPEECH_MODEL?: string;
  AYLLO_SPEECH_VOICE?: string;
  ANTHROPIC_API_KEY?: string;
  OPENAI_API_KEY?: string;
  AI_ENABLED?: string;
  AI_MATCHING_ENABLED?: string;
  AI_MATCHING_MODEL?: string;
  // Phone calls and verification (see docs/voice-setup.md)
  CRON_SECRET?: string;
  VOICE_CALLS_ENABLED?: string;
  VOICE_VERIFICATION_ENABLED?: string;
  VOICE_MODE?: string;
  VOICE_PUBLIC_URL?: string;
  VOICE_TEST_NUMBERS?: string;
  VOICE_TRUST_TEST_NUMBERS?: string;
  PHONE_ENCRYPTION_KEY?: string;
  VAPI_PUBLIC_KEY?: string;
  VAPI_API_KEY?: string;
  VAPI_ASSISTANT_ID?: string;
  VAPI_PHONE_NUMBER_ID?: string;
  VAPI_WEBHOOK_SECRET?: string;
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_VERIFY_SERVICE_SID?: string;
  TWILIO_TRIAL_MODE?: string;
  // Local development and tests only
  AYLLO_DEV_AUTH?: string;
  AYLLO_DATA_DIR?: string;
  // Set by the host
  VERCEL?: string;
  NODE_ENV?: string;
}

// Read through a variable on purpose. Bundlers replace the literal expression
// `process.env.NODE_ENV` with a build-time constant; the safety checks below must see
// the environment the server is really running in.
const runtime: Record<string, string | undefined> = process.env;

/** Live, typed view of `process.env`. Values are read when used, never copied at import time. */
export const env: Env = runtime;

/** True on Vercel and on any server started in production mode. Dev-only features are refused there. */
export function isProduction(e: Env = env): boolean {
  return !!e.VERCEL || e.NODE_ENV === "production";
}

/** Public origin of the app (no trailing slash), from APP_URL. Empty when unset or not http(s). */
export function appOrigin(e: Env = env): string {
  try {
    const url = new URL(e.APP_URL || "");
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : "";
  } catch {
    return "";
  }
}
