import { AYLLO_SPEECH_STYLE } from "./ayllo/personality.ts";
import type { AiEnvironment } from "./ai/types.ts";
import type { Db } from "./platform/db.ts";

export type SpeechEnvironment = AiEnvironment & {
  AYLLO_SPEECH_ENABLED?: string;
  AYLLO_SPEECH_MODEL?: string;
  AYLLO_SPEECH_VOICE?: string;
};
const off = (value?: string) => /^(false|0|off|no)$/i.test(value || "");
export const speechReady = (env: SpeechEnvironment) => env.AYLLO_SPEECH_ENABLED === "true" && !off(env.AI_ENABLED) && !off(env.AI_MATCHING_ENABLED) && !!env.OPENAI_API_KEY?.trim();
const normalized = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const voices = ["marin", "cedar", "coral", "sage", "shimmer"];

/** Render supplied words only. Reject an audio transcript that adds or changes their meaning. */
export async function renderSpeech(env: SpeechEnvironment, text: string, fetcher: typeof fetch = fetch, signal?: AbortSignal): Promise<Uint8Array | null> {
  if (!speechReady(env) || !text.trim() || text.length > 350) return null;
  try {
    const response = await fetcher("https://api.openai.com/v1/chat/completions", {
      method: "POST", redirect: "manual",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.OPENAI_API_KEY!.trim() },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: env.AYLLO_SPEECH_MODEL || "gpt-audio-1.5", store: false, max_completion_tokens: 1200,
        modalities: ["text", "audio"], audio: { voice: voices.includes(env.AYLLO_SPEECH_VOICE || "") ? env.AYLLO_SPEECH_VOICE : "marin", format: "mp3" },
        messages: [{ role: "system", content: AYLLO_SPEECH_STYLE }, { role: "user", content: JSON.stringify({ textToRead: text }) }],
      }),
    });
    if (!response.ok) return null;
    const data = await response.json() as { choices?: { finish_reason?: string; message?: { audio?: { data?: string; transcript?: string } } }[] };
    const choice = data.choices?.[0], audio = choice?.message?.audio;
    if (choice?.finish_reason !== "stop" || !audio?.data || audio.data.length > 4_000_000 || !audio.transcript || normalized(audio.transcript) !== normalized(text)) return null;
    const bytes = Uint8Array.from(atob(audio.data), char => char.charCodeAt(0));
    return bytes.length >= 8 ? bytes : null;
  } catch { return null; }
}

const error = (message: string, status: number) => Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });

/** Called only after authentication, origin validation and JSON size checks. Quota claims are atomic. */
export async function speechResponse(data: unknown, userId: string, db: Db, env: SpeechEnvironment, fetcher: typeof fetch = fetch, signal?: AbortSignal): Promise<Response> {
  const body = data as { text?: unknown; consent?: unknown } | null;
  if (!body || typeof body.text !== "string" || !body.text.trim() || body.text.length > 350 || body.consent !== true) return error("Choose a short Ayllo reply and agree to AI-generated speech.", 400);
  if (!speechReady(env)) return error("Natural voice is unavailable. Your browser voice can still be used.", 503);
  const day = Math.floor(Date.now() / 86400000);
  const quota = await db.prepare("INSERT INTO ai_usage(id,user_id,day,count) VALUES(?,?,?,1) ON CONFLICT(id) DO UPDATE SET count=ai_usage.count+1 WHERE ai_usage.count<30")
    .bind("speech:" + userId + ":" + day, userId, day).run();
  if (!quota.meta.changes) return error("Natural voice allowance reached for today. You can still type or use the browser voice.", 429);
  const bytes = await renderSpeech(env, body.text.trim(), fetcher, signal);
  if (!bytes) return error("Natural voice could not play. Your request is unchanged.", 502);
  return new Response(bytes as BodyInit, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
