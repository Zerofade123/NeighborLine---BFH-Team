import type { RequestView } from "@/lib/client/types";

/** The person's latest request for a listing, ignoring withdrawn ones when a live one exists. */
export function requestFor(requests: readonly RequestView[] | undefined, listingId: string): RequestView | null {
  const all = (requests ?? []).filter((request) => request.listingId === listingId);
  return all.find((request) => request.state !== "withdrawn") ?? all[0] ?? null;
}
