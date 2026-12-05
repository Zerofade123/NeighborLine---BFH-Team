/* The Matches inbox. Shapes: lib/community/api.ts and lib/community/service.ts. */
import { get, patch, post } from "./api.ts";
import type { MatchesResult, Ok } from "./types.ts";
import { hideTestData } from "./visible.ts";

/** GET /api/matches: current matches for the person's open needs, best first. Test data is removed. */
export async function listMatches(signal?: AbortSignal): Promise<MatchesResult> {
  const data = await get<MatchesResult>("matches", signal);
  const matches = hideTestData(data.matches);
  return { ...data, matches, unread: matches.filter((match) => !match.read).length };
}

/** PATCH /api/matches/:id {action:"read"}: clear the "New" mark. */
export function markMatchRead(matchId: string): Promise<Ok> {
  return patch<Ok>("matches/" + matchId, { action: "read" });
}

/** PATCH /api/matches/:id {action:"dismiss"}: "Not for me". The match leaves the inbox. */
export function dismissMatch(matchId: string): Promise<Ok> {
  return patch<Ok>("matches/" + matchId, { action: "dismiss" });
}

/** POST /api/matches {action:"refresh"}: check every open need against the board again. */
export function refreshMatches(): Promise<Ok> {
  return post<Ok>("matches", { action: "refresh" });
}
