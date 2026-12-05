import { getDb } from "../../../../lib/platform/db";
import { env } from "../../../../lib/platform/env";
import { VoiceService } from "../../../../lib/voice/service";
import { callWorker } from "../../../../lib/voice/worker";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  return callWorker(request, env.CRON_SECRET, () => new VoiceService(getDb(), env).dispatch(3));
}
