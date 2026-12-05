/*
  The one status line of Ayllo: Asked → Matched → Requested → Chosen → Pickup planned → Given.
  Every screen derives its status from here, so a need, a match, an interest request, a listing
  and a phone call always tell the same story.

  Mapping (API field → step):
    need.status "open", no match yet                         → Asked
    a match exists for the need (GET /api/matches)           → Matched
    request.state "pending"                                  → Requested
    request.state "accepted", no pickup plan                 → Chosen
    request.state "accepted" + request.handoff               → Pickup planned
    request.state "completed" / listing.status "given" /
      need.status "fulfilled"                                → Given
    listing.status "available", no pending request (giver)   → no step yet ("On the board")
    listing.status "available" + pending request (giver)     → Requested
    listing.status "reserved" (giver), no handoff            → Chosen
    listing.status "reserved" + listing.handoff (giver)      → Pickup planned
    call job queued/starting/calling/ringing                 → Matched (Ayllo is calling)
    call job accepted/transferring/pickup_pending            → Chosen
    call job completed                                       → Given
    call job declined/no_answer/failed/cancelled             → Matched, stopped
    request.state covered/need_closed/blocked/expired/
      withdrawn/unavailable                                  → Requested, stopped
    need.status "cancelled"                                  → Asked, stopped
*/
import type { CallJob, CallJobStatus, Listing, Match, Need, RequestState, RequestView } from "./types.ts";

export type StatusStepId = "asked" | "matched" | "requested" | "chosen" | "pickup" | "given";

export interface StatusStep {
  id: StatusStepId;
  label: string;
}

export const STATUS_STEPS: StatusStep[] = [
  { id: "asked", label: "Asked" },
  { id: "matched", label: "Matched" },
  { id: "requested", label: "Requested" },
  { id: "chosen", label: "Chosen" },
  { id: "pickup", label: "Pickup planned" },
  { id: "given", label: "Given" },
];

export type StatusTone = "neutral" | "active" | "success" | "warning";

export interface StatusInfo {
  /** The step reached. null when the line has not started (an item nobody asked for yet). */
  step: StatusStepId | null;
  /** One short sentence for the person, e.g. "Waiting for Maya to choose". */
  label: string;
  tone: StatusTone;
  /** True when the flow ended before "Given" (expired, withdrawn, declined…). The line is drawn muted. */
  stopped: boolean;
}

export function stepIndex(step: StatusStepId | null): number {
  return step ? STATUS_STEPS.findIndex((entry) => entry.id === step) : -1;
}

const info = (step: StatusStepId | null, label: string, tone: StatusTone = "active", stopped = false): StatusInfo => ({
  step,
  label,
  tone,
  stopped,
});

const stoppedRequestLabels: Record<Exclude<RequestState, "pending" | "accepted" | "completed">, string> = {
  covered: "Another item is already reserved for this need",
  need_closed: "This need was closed",
  blocked: "Blocked",
  expired: "Expired after 48 hours without an answer",
  withdrawn: "Withdrawn",
  unavailable: "No longer available",
};

/** Status of one interest request, for the neighbor who sent it. */
export function statusForRequest(request: Pick<RequestView, "state" | "handoff" | "name">): StatusInfo {
  switch (request.state) {
    case "pending":
      return info("requested", "Waiting for the giver to choose");
    case "accepted":
      return request.handoff
        ? info("pickup", "Pickup planned. Check the plan before you head out", "success")
        : info("chosen", "You were chosen. The giver is adding a pickup plan", "success");
    case "completed":
      return info("given", "Given. Enjoy it", "success");
    default:
      return info("requested", stoppedRequestLabels[request.state] ?? "Closed", "warning", true);
  }
}

/** Status of an interest request, for the giver who received it. */
export function statusForIncomingRequest(request: Pick<RequestView, "state" | "handoff" | "name" | "canApprove">): StatusInfo {
  if (request.state === "pending") return info("requested", request.name + " is interested");
  if (request.state === "accepted")
    return request.handoff
      ? info("pickup", "Pickup planned with " + request.name, "success")
      : info("chosen", "You chose " + request.name + ". Add a pickup plan", "success");
  if (request.state === "completed") return info("given", "Given to " + request.name, "success");
  return info("requested", stoppedRequestLabels[request.state] ?? "Closed", "warning", true);
}

/**
 * Status of a match in the inbox. Pass the person's request for the same listing when there is one
 * (mine.requests.find(r => r.listingId === match.item.id)).
 */
export function statusForMatch(match: Pick<Match, "item">, request?: Pick<RequestView, "state" | "handoff" | "name"> | null): StatusInfo {
  if (request && request.state !== "withdrawn") return statusForRequest(request);
  if (match.item.status === "given") return info("matched", "This item has been given", "warning", true);
  if (match.item.status === "reserved") return info("matched", "Reserved for another neighbor", "warning", true);
  return info("matched", "Matched. Tell the giver you are interested");
}

/**
 * Status of one of the person's needs. Pass what the page already has:
 * the matches for this need and the requests sent for it.
 */
export function statusForNeed(
  need: Pick<Need, "id" | "status">,
  related: { matches?: Pick<Match, "needId">[]; requests?: Pick<RequestView, "needId" | "state" | "handoff" | "name">[] } = {},
): StatusInfo {
  const requests = (related.requests ?? []).filter((request) => request.needId === need.id);
  if (need.status === "fulfilled") return info("given", "Given. This need is covered", "success");
  if (need.status === "cancelled") return info("asked", "Closed", "neutral", true);
  if (need.status === "reserved") {
    const accepted = requests.find((request) => request.state === "accepted");
    return accepted ? statusForRequest(accepted) : info("chosen", "An item is reserved for you", "success");
  }
  if (requests.some((request) => request.state === "pending")) return info("requested", "Waiting for the giver to choose");
  const matches = (related.matches ?? []).filter((match) => match.needId === need.id).length;
  if (matches) return info("matched", matches === 1 ? "1 match is waiting for you" : matches + " matches are waiting for you");
  return info("asked", "Ayllo is watching new posts for you", "neutral");
}

/** Status of a listing, for the giver who owns it. Pass the incoming requests for this listing. */
export function statusForListing(
  listing: Pick<Listing, "id" | "status" | "handoff" | "kind">,
  incoming: Pick<RequestView, "listingId" | "canApprove" | "name" | "state">[] = [],
): StatusInfo {
  if (listing.status === "given") return info("given", listing.kind === "request" ? "Fulfilled" : "Given", "success");
  if (listing.status === "reserved") {
    const chosen = incoming.find((request) => request.listingId === listing.id && request.state === "accepted");
    const who = chosen ? " with " + chosen.name : "";
    return listing.handoff
      ? info("pickup", "Pickup planned" + who, "success")
      : info("chosen", "Reserved" + (chosen ? " for " + chosen.name : "") + ". Add a pickup plan", "success");
  }
  const waiting = incoming.filter((request) => request.listingId === listing.id && request.canApprove).length;
  if (waiting) return info("requested", waiting === 1 ? "1 neighbor is interested" : waiting + " neighbors are interested");
  return info(null, "On the board", "neutral");
}

/** Status of a public listing for a visitor who has not asked for it. */
export function statusForPublicListing(listing: Pick<Listing, "status">): StatusInfo {
  if (listing.status === "given") return info("given", "Given", "success");
  if (listing.status === "reserved") return info("chosen", "Reserved for a neighbor", "warning");
  return info(null, "Available", "neutral");
}

const callLabels: Record<CallJobStatus, string> = {
  queued: "Match found. Waiting for a call slot",
  starting: "Ayllo is preparing a call",
  calling: "Ayllo is on the call",
  ringing: "Ayllo is calling",
  accepted: "A clear yes. Reserved",
  transferring: "Connecting to the giver",
  pickup_pending: "Reserved. Pickup still needs a plan",
  declined: "This match was declined",
  no_answer: "No answer. The hold was released",
  failed: "The call could not be completed",
  cancelled: "Introduction stopped",
  completed: "Handoff complete",
};

/** Status of a phone introduction. */
export function statusForCall(job: Pick<CallJob, "status">): StatusInfo {
  const label = callLabels[job.status] ?? "Check your introduction";
  switch (job.status) {
    case "queued":
    case "starting":
    case "calling":
    case "ringing":
      return info("matched", label);
    case "accepted":
    case "transferring":
    case "pickup_pending":
      return info("chosen", label, "success");
    case "completed":
      return info("given", label, "success");
    default:
      return info("matched", label, "warning", true);
  }
}

/** True while a call is being placed: show "Ayllo is calling you about …" inside the match. */
export function callInProgress(job: Pick<CallJob, "status">): boolean {
  return job.status === "queued" || job.status === "starting" || job.status === "calling" || job.status === "ringing" || job.status === "transferring";
}

/** "Ayllo is calling you about the grey chair". */
export function callSentence(job: Pick<CallJob, "status" | "title" | "role">): string {
  const about = "the " + job.title.replace(/^(?:a|an|the)\s+/i, "").toLowerCase();
  if (job.status === "queued") return job.role === "giver" ? "Ayllo will ask a matched neighbor about your item" : "Ayllo will call you about " + about;
  if (job.status === "transferring") return "Ayllo is connecting you with the " + (job.role === "giver" ? "neighbor" : "giver") + " about " + about;
  if (callInProgress(job)) return job.role === "giver" ? "Ayllo is asking a matched neighbor about your item" : "Ayllo is calling you about " + about;
  return callLabels[job.status] ?? "Check your introduction";
}

/** A failed or unanswered call can be retried once, when the phone service is on. */
export function canRetryCall(job: Pick<CallJob, "status" | "attempts" | "outcome">, serviceEnabled: boolean): boolean {
  return serviceEnabled && (job.status === "failed" || job.status === "no_answer") && job.attempts < 2 && job.outcome !== "provider_result_unknown";
}
