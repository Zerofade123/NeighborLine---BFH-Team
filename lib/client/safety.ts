/* Reports and blocks. Shapes: lib/community/api.ts. */
import { get, patch, post } from "./api.ts";
import type { Block, BlockPayload, Ok, ReportPayload, ReportResult } from "./types.ts";
import { hideTestData } from "./visible.ts";

/** POST /api/safety {action:"report"}. Up to 10 reports a day. Show `message` from the result. */
export function reportTarget(payload: ReportPayload): Promise<ReportResult> {
  return post<ReportResult>("safety", { action: "report", ...payload, details: (payload.details ?? "").trim() });
}

/**
 * POST /api/safety {action:"block"}: block the person behind a listing or a request.
 * Releases any reservation between the two people and withdraws their requests.
 */
export function blockUser(payload: BlockPayload): Promise<Ok> {
  return post<Ok>("safety", { action: "block", ...payload });
}

/** PATCH /api/safety/:blockId: undo a block. */
export function unblockUser(blockId: string): Promise<Ok> {
  return patch<Ok>("safety/" + blockId, {});
}

/** GET /api/safety: the people this person has blocked, newest first. */
export async function listBlocks(signal?: AbortSignal): Promise<Block[]> {
  const data = await get<{ blocks: Block[] }>("safety", signal);
  return hideTestData(data.blocks);
}
