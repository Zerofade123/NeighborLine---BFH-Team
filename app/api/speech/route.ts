import { getUser } from "../../../lib/platform/auth";
import { env } from "../../../lib/platform/env";
import { sameOrigin } from "../../../lib/platform/origin";
import { databaseMode, getDb } from "../../../lib/platform/db";
import { speechResponse } from "../../../lib/speech";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  if (!sameOrigin(request)) return fail("Open this voice from Ayllo.", 403);
  const user = await getUser();
  if (!user) return fail("Sign in to use Ayllo's natural voice.", 401);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail("Use JSON for this request.", 415);
  if (Number(request.headers.get("content-length") || 0) > 4096) return fail("Keep the voice request short.", 413);
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 4096) return fail("Keep the voice request short.", 413);
    if (databaseMode() === "unavailable") return fail("Voice is unavailable right now.", 503);
    let data: unknown;
    try { data = JSON.parse(raw); } catch { return fail("The voice request could not be read.", 400); }
    return await speechResponse(data, user.userId, getDb(), env, fetch, request.signal);
  } catch { return fail("Voice is unavailable right now. You can still type.", 503); }
}
