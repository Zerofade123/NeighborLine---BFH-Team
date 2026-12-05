/* Small helpers shared by the P5 pages under /me. Pure: no React, no fetching. */
import { routes } from "@/components/ayllo/AppShell";
import { ApiError, toApiError } from "@/lib/client/api";
import { needItem } from "@/lib/client/format";
import { STATUS_STEPS, type StatusInfo } from "@/lib/client/status";
import type { Listing, Mine, Need, RequestView } from "@/lib/client/types";

/** The manage page of one of my items. There is no entry for it in `routes`. */
export function meItemHref(id: string): string {
  return routes.me + "/items/" + encodeURIComponent(id);
}

/** Interest requests on my items that still wait for my answer. */
export function waitingRequests(incoming: RequestView[] | undefined, listingId?: string): RequestView[] {
  return (incoming ?? []).filter((request) => request.canApprove && request.state === "pending" && (!listingId || request.listingId === listingId));
}

/** Needs that are still being looked for (open, or with an item reserved). */
export function isActiveNeed(need: Pick<Need, "status">): boolean {
  return need.status === "open" || need.status === "reserved";
}

export function meCounts(mine: Mine | undefined): { waitingRequests: number; openNeeds: number } {
  return {
    waitingRequests: waitingRequests(mine?.incoming).length,
    openNeeds: (mine?.needs ?? []).filter(isActiveNeed).length,
  };
}

/** My offers (not the public requests I posted, which live under My needs), newest first. */
export function myOffers(mine: Mine | undefined): Listing[] {
  return (mine?.listings ?? []).filter((listing) => listing.kind !== "request").sort((a, b) => b.createdAt - a.createdAt);
}

/** "Looking for a calculus textbook" → "Calculus textbook". */
export function needHeading(title: string): string {
  const item = needItem(title) || title.trim();
  return item ? item[0].toUpperCase() + item.slice(1) : "Something";
}

/** A message that is safe to show for any thrown value. */
export function errorText(error: unknown): string {
  return toApiError(error).message;
}

export function needsSignIn(error: unknown): boolean {
  return error instanceof ApiError && error.signIn;
}

/**
 * Starting text of a pickup plan. CUNY first: a public campus spot such as a library lobby or a
 * student center is the suggested place. Never an address.
 */
export const PICKUP_TEMPLATE = [
  "Day and time: ",
  "Agreed public pickup spot (a campus library lobby or student center works well): ",
  "Landmark and lifting help: ",
].join("\n");

/** True when the plan text still holds only the template labels. */
export function isBlankPlan(text: string): boolean {
  const filled = text
    .split("\n")
    .map((line) => line.replace(/^[^:]*:/, "").trim())
    .filter(Boolean);
  return filled.length === 0;
}

/**
 * StatusLine props for the compact variant, without the sentence when it only repeats the step
 * ("Given · Given"). The full variant keeps statusProps().
 */
export function compactStatus(info: StatusInfo): { step: StatusInfo["step"]; stopped: boolean; label?: string } {
  const step = STATUS_STEPS.find((entry) => entry.id === info.step);
  return { step: info.step, stopped: info.stopped, label: step && step.label.toLowerCase() === info.label.toLowerCase() ? undefined : info.label };
}
