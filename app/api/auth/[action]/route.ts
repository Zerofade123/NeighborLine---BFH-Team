import { authApi } from "../../../../lib/platform/auth";

export const dynamic = "force-dynamic";

// POST /api/auth/sign-up | sign-in | magic-link | sign-out
export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  let payload: Record<string, unknown> = {};
  try {
    const raw = await request.text();
    if (raw.length > 10_000) return Response.json({ error: "Request too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    if (raw) payload = JSON.parse(raw);
  } catch {
    return Response.json({ error: "We could not read that request. Please try again." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  return authApi(request, action, payload);
}
