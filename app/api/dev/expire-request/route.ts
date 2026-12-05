// Test hook, local only. The integration suite needs one request to be past its 48-hour
// lifetime; the old suite edited the local SQLite file, which PGlite does not allow from
// another process. Available only where development sign-in is (never on Vercel, never in production).
import { devAuthEnabled } from "../../../../lib/platform/auth";
import { databaseMode, getDb } from "../../../../lib/platform/db";
import { sameOrigin } from "../../../../lib/platform/origin";

export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (!devAuthEnabled() || databaseMode() !== "pglite") return json({ error: "Not found." }, 404);
  if (!sameOrigin(request)) return json({ error: "Please submit this action from Ayllo." }, 403);
  let id: unknown;
  try { id = (await request.json()).requestId; } catch { return json({ error: "Invalid request." }, 400); }
  if (typeof id !== "string" || !id) return json({ error: "Invalid request." }, 400);
  const result = await getDb().prepare("UPDATE requests SET expires_at=0 WHERE id=?").bind(id).run();
  return result.meta.changes ? json({ ok: true }) : json({ error: "Request not found." }, 404);
}
