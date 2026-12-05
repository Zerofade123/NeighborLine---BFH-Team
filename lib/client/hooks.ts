"use client";
/*
  React hooks over the shared data cache. Every component that calls the same hook
  shares one request and one copy of the data: the shell and the pages never fetch twice.

    const { user, loading } = useSession();
    const { matches, unread, loading, error, refresh } = useMatches();

  After a mutation, call the hook's `refresh()` (or refreshAfterChange() for the usual set).
*/
import { useEffect, useSyncExternalStore } from "react";

import type { ApiError } from "./api.ts";
import { getMine, listListings } from "./listings.ts";
import { dismissMatch, listMatches, markMatchRead, refreshMatches } from "./matches.ts";
import { listBlocks } from "./safety.ts";
import { getSession, signOut } from "./session.ts";
import { createResource, resetAllResources, type Resource, type ResourceState } from "./store.ts";
import type { Block, CallJobsResult, Listing, Match, MatchesResult, Mine, PhoneProfileResult, Session, SessionUser } from "./types.ts";
import { getPhoneProfile, listCallJobs } from "./voice.ts";

const sessionResource = createResource<Session>((signal) => getSession(signal));
const matchesResource = createResource<MatchesResult>((signal) => listMatches(signal));
const listingsResource = createResource<Listing[]>((signal) => listListings(signal));
const mineResource = createResource<Mine>((signal) => getMine({ signal }));
const blocksResource = createResource<Block[]>((signal) => listBlocks(signal));
const phoneResource = createResource<PhoneProfileResult>((signal) => getPhoneProfile(signal));
const callsResource = createResource<CallJobsResult>((signal) => listCallJobs(signal));

interface UseResourceOptions {
  /** When false, nothing is fetched and the hook reports "not loading, no data". */
  enabled?: boolean;
  /** Poll every N milliseconds while the tab is visible. */
  refreshInterval?: number;
}

const DISABLED: ResourceState<never> = { data: undefined, error: null, loading: false, validating: false };
const SERVER: ResourceState<never> = { data: undefined, error: null, loading: true, validating: false };

function useResource<T>(resource: Resource<T>, { enabled = true, refreshInterval = 0 }: UseResourceOptions = {}): ResourceState<T> {
  const state = useSyncExternalStore(resource.subscribe, resource.getState, () => SERVER as ResourceState<T>);

  useEffect(() => {
    if (!enabled) return;
    const current = resource.getState();
    if (current.data === undefined && !current.validating && !current.error) void resource.revalidate();
  }, [resource, enabled]);

  useEffect(() => {
    if (!enabled || !refreshInterval) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void resource.revalidate();
    }, refreshInterval);
    return () => window.clearInterval(timer);
  }, [resource, enabled, refreshInterval]);

  return enabled ? state : (DISABLED as ResourceState<T>);
}

export interface UseSession {
  session: Session | undefined;
  /** null when signed out, undefined while loading. */
  user: SessionUser | null | undefined;
  signedIn: boolean;
  aiAvailable: boolean;
  naturalVoiceAvailable: boolean;
  /** Known NYC neighborhoods, for the datalist of the neighborhood field. */
  places: string[];
  loading: boolean;
  error: ApiError | null;
  refresh: () => Promise<void>;
}

const NO_PLACES: string[] = [];

/** Who is signed in. A failed request counts as signed out, with `error` set. */
export function useSession(): UseSession {
  const state = useResource(sessionResource);
  const user = state.data ? state.data.user : state.error ? null : undefined;
  return {
    session: state.data,
    user,
    signedIn: !!user,
    aiAvailable: !!state.data?.aiAvailable,
    naturalVoiceAvailable: !!state.data?.naturalVoiceAvailable,
    places: state.data?.places ?? NO_PLACES,
    loading: state.loading,
    error: state.error,
    refresh: sessionResource.revalidate,
  };
}

export interface UseMatches {
  matches: Match[];
  unread: number;
  loading: boolean;
  error: ApiError | null;
  /** True while a background refresh is running. */
  validating: boolean;
  refresh: () => Promise<void>;
  /** Clear the "New" mark. Updates the badge at once, then confirms with the server. */
  markRead: (matchId: string) => Promise<void>;
  /** "Not for me". Removes the match at once, then confirms with the server. Throws ApiError on failure. */
  dismiss: (matchId: string) => Promise<void>;
  /** Ask the server to check every open need against the board again, then reload. Throws ApiError on failure. */
  checkAgain: () => Promise<void>;
}

const NO_MATCHES: Match[] = [];
const MATCH_POLL = 30_000;

/** The Matches inbox and its unread count. Fetches only when signed in, and polls every 30 s while visible. */
export function useMatches(): UseMatches {
  const { signedIn, loading: sessionLoading } = useSession();
  const state = useResource(matchesResource, { enabled: signedIn, refreshInterval: MATCH_POLL });
  return {
    matches: state.data?.matches ?? NO_MATCHES,
    unread: state.data?.unread ?? 0,
    loading: sessionLoading || (signedIn && state.loading),
    error: state.error,
    validating: state.validating,
    refresh: matchesResource.revalidate,
    markRead,
    dismiss,
    checkAgain,
  };
}

function withMatches(update: (matches: Match[]) => Match[]): void {
  matchesResource.mutate((current) => {
    if (!current) return current;
    const matches = update(current.matches);
    return { ...current, matches, unread: matches.filter((match) => !match.read).length };
  });
}

async function markRead(matchId: string): Promise<void> {
  withMatches((matches) => matches.map((match) => (match.id === matchId ? { ...match, read: true } : match)));
  try {
    await markMatchRead(matchId);
  } catch {
    void matchesResource.revalidate();
  }
}

async function dismiss(matchId: string): Promise<void> {
  withMatches((matches) => matches.filter((match) => match.id !== matchId));
  try {
    await dismissMatch(matchId);
  } catch (error) {
    await matchesResource.revalidate();
    throw error;
  }
}

async function checkAgain(): Promise<void> {
  await refreshMatches();
  await matchesResource.revalidate();
}

export interface UseData<T> {
  data: T | undefined;
  loading: boolean;
  error: ApiError | null;
  validating: boolean;
  refresh: () => Promise<void>;
}

function asData<T>(state: ResourceState<T>, resource: Resource<T>, waiting = false): UseData<T> {
  return { data: state.data, loading: waiting || state.loading, error: state.error, validating: state.validating, refresh: resource.revalidate };
}

/** The public board: available items and requests. Works signed out. Polls every 30 s while visible. */
export function useListings(): UseData<Listing[]> {
  return asData(useResource(listingsResource, { refreshInterval: MATCH_POLL }), listingsResource);
}

/** My corner: my items, requests sent and received, my needs. Signed in only. */
export function useMine(): UseData<Mine> {
  const { signedIn, loading } = useSession();
  return asData(useResource(mineResource, { enabled: signedIn }), mineResource, loading);
}

/** People the person has blocked. Signed in only. */
export function useBlocks(): UseData<Block[]> {
  const { signedIn, loading } = useSession();
  return asData(useResource(blocksResource, { enabled: signedIn }), blocksResource, loading);
}

/** Phone number status, call consents and whether the call service is on. Signed in only. */
export function usePhoneProfile(): UseData<PhoneProfileResult> {
  const { signedIn, loading } = useSession();
  return asData(useResource(phoneResource, { enabled: signedIn }), phoneResource, loading);
}

/** Call history. Signed in only. Pass `live` to poll every 10 s while a call is in progress. */
export function useCallJobs(live = false): UseData<CallJobsResult> {
  const { signedIn, loading } = useSession();
  return asData(useResource(callsResource, { enabled: signedIn, refreshInterval: live ? 10_000 : 0 }), callsResource, loading);
}

/**
 * Reload what a mutation may have changed: the board, My corner and the inbox.
 * Call it after publishing, sending interest, choosing a neighbor, releasing, confirming given, blocking…
 */
export async function refreshAfterChange(): Promise<void> {
  await Promise.all(
    [listingsResource, mineResource, matchesResource, blocksResource]
      .filter((resource) => resource.active > 0 || resource.getState().data !== undefined)
      .map((resource) => resource.revalidate()),
  );
}

/** Reload the session, e.g. after saving My area. */
export function refreshSession(): Promise<void> {
  return sessionResource.revalidate();
}

/** Forget all cached data and reload what is on screen. Call after sign-in. */
export function resetClientData(): void {
  resetAllResources();
}

/** Sign out, forget every cached answer, and leave the shell in its signed-out state. */
export async function signOutAndReset(): Promise<void> {
  await signOut();
  resetAllResources();
}
