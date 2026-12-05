import { validWebhookAuthorization } from "./privacy.ts";

export interface DispatchReport { enabled: boolean; attempted: number }

/** Authenticate before opening the database or contacting a provider. Never expose match details. */
export async function callWorker(
  request: Request,
  secret: string | undefined,
  dispatch: () => Promise<DispatchReport>,
): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  if (!(await validWebhookAuthorization(request.headers.get("authorization"), secret))) {
    return Response.json({ error: "Unauthorized." }, { status: 401, headers });
  }
  try {
    const report = await dispatch();
    console.info("Ayllo call worker", JSON.stringify(report));
    return Response.json({ ok: true, ...report }, { headers });
  } catch {
    console.error("Ayllo call worker could not complete");
    return Response.json({ error: "Queue recovery could not complete." }, { status: 503, headers });
  }
}
