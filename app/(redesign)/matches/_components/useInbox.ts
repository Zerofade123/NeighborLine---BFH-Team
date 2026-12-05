"use client";

import { useSyncExternalStore } from "react";

import { useCallJobs, useMatches, useMine, usePhoneProfile } from "@/lib/client/hooks";
import { statusForMatch, type StatusInfo } from "@/lib/client/status";
import type { CallJob, Match, RequestView } from "@/lib/client/types";
import { canUseCalls } from "@/lib/client/voice";

import { requestFor } from "../../item/_components/requestFor";

export interface InboxEntry {
  match: Match;
  /** The person's own interest request for this item, if any. */
  request: RequestView | null;
  status: StatusInfo;
  /** The phone introduction for this item, only when calls are on. */
  job: CallJob | null;
}

const NO_JOBS: CallJob[] = [];

/** The inbox with everything each row needs: the request already sent, the status, the call in progress. */
export function useInbox() {
  const inbox = useMatches();
  const mine = useMine();
  const phone = usePhoneProfile();
  const callsOn = !!phone.data?.config.enabled && canUseCalls(phone.data, "recipient");
  const calls = useCallJobs(callsOn);
  const jobs = callsOn ? (calls.data?.jobs ?? NO_JOBS) : NO_JOBS;

  const entries: InboxEntry[] = inbox.matches.map((match) => {
    const request = requestFor(mine.data?.requests, match.item.id);
    return {
      match,
      request,
      status: statusForMatch(match, request),
      job: jobs.find((job) => job.listingId === match.item.id && job.role === "recipient") ?? null,
    };
  });

  return { ...inbox, entries, mine, callsOn };
}

const DESKTOP = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True from 1024 px, where the inbox shows the list and the selected match side by side. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  );
}
