/* The person's needs. A need is created by publishing a request or by sending interest with a new need name. */
import { patch } from "./api.ts";
import { emptyAttributes } from "./categories.ts";
import type { NeedDetailsPayload, Ok } from "./types.ts";

/** PATCH /api/needs/:id {action:"details"}: edit an open need. The server looks for matches again. */
export function saveNeedDetails(needId: string, payload: Pick<NeedDetailsPayload, "area" | "description"> & Partial<NeedDetailsPayload>): Promise<Ok> {
  return patch<Ok>("needs/" + needId, {
    action: "details",
    area: payload.area.trim(),
    description: payload.description.trim(),
    attributes: { ...emptyAttributes, ...payload.attributes },
  });
}

/** PATCH /api/needs/:id {action:"fulfilled"}: "I got this elsewhere". Releases any reservation. */
export function markNeedFulfilled(needId: string): Promise<Ok> {
  return patch<Ok>("needs/" + needId, { action: "fulfilled" });
}

/** PATCH /api/needs/:id {action:"cancelled"}: the person no longer needs it. */
export function cancelNeed(needId: string): Promise<Ok> {
  return patch<Ok>("needs/" + needId, { action: "cancelled" });
}

/** PATCH /api/needs/:id {action:"reopen"}: open a closed need again. Old requests stay withdrawn. */
export function reopenNeed(needId: string): Promise<Ok> {
  return patch<Ok>("needs/" + needId, { action: "reopen" });
}

/** PATCH /api/needs/:id {action:"phone-introductions"}: allow or stop calls about matches for one need. */
export function setNeedCalls(needId: string, enabled: boolean, details: { area?: string; description?: string } = {}): Promise<Ok> {
  return patch<Ok>("needs/" + needId, { action: "phone-introductions", enabled, ...details });
}
