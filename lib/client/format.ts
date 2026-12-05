/*
  Small, pure formatting helpers. No dates libraries, no Intl surprises between server and browser:
  anything time-based takes `now` so it can be rendered deterministically.
*/
import type { Listing, Match, SessionUser } from "./types.ts";
import { radiusLabel } from "./categories.ts";

/** "Maya Lopez" → "Maya". Falls back to "Neighbor". */
export function firstName(name: unknown): string {
  const first = String(name ?? "").trim().split(/\s+/)[0] ?? "";
  return first || "Neighbor";
}

/** First letter for an avatar. */
export function initial(name: unknown): string {
  return (firstName(name)[0] ?? "N").toUpperCase();
}

export function plural(count: number, one: string, many = one + "s"): string {
  return count + " " + (count === 1 ? one : many);
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", then a short date. */
export function relativeTime(timestamp: number, now: number = Date.now()): string {
  const elapsed = now - timestamp;
  if (!Number.isFinite(elapsed)) return "";
  if (elapsed < MINUTE) return "just now";
  if (elapsed < HOUR) return Math.floor(elapsed / MINUTE) + " min ago";
  if (elapsed < DAY) return Math.floor(elapsed / HOUR) + " h ago";
  if (elapsed < 2 * DAY) return "yesterday";
  if (elapsed < 7 * DAY) return Math.floor(elapsed / DAY) + " days ago";
  return shortDate(timestamp);
}

/** "in 5 h", "in 2 days", or "expired". For the 48-hour life of an interest request. */
export function timeLeft(timestamp: number, now: number = Date.now()): string {
  const left = timestamp - now;
  if (!Number.isFinite(left) || left <= 0) return "expired";
  if (left < HOUR) return "in " + Math.max(1, Math.round(left / MINUTE)) + " min";
  if (left < DAY) return "in " + Math.round(left / HOUR) + " h";
  return "in " + plural(Math.round(left / DAY), "day");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec 5". Uses UTC so the server and the browser print the same text. */
export function shortDate(timestamp: number): string {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? "" : MONTHS[date.getUTCMonth()] + " " + date.getUTCDate();
}

/** 0.82 → "0.8 mi", 2.4 → "2 mi", 0.02 → "nearby". */
export function formatMiles(miles: number): string {
  if (!Number.isFinite(miles) || miles < 0) return "";
  if (miles < 0.05) return "nearby";
  return (miles < 1 ? miles.toFixed(1) : String(Math.round(miles))) + " mi";
}

/** "Harlem · within 3 mi". Empty when My area is not set. */
export function areaLine(user: Pick<SessionUser, "area" | "radius"> | null | undefined): string {
  return user?.area ? user.area + " · " + radiusLabel(user.radius).toLowerCase() : "";
}

/** "From Maya · Harlem": the credit line that opens every item card. */
export function giverLine(item: Pick<Listing, "name" | "area" | "mine">): string {
  return (item.mine ? "From you" : "From " + firstName(item.name)) + (item.area ? " · " + item.area : "");
}

/** "Looking for a study chair" → "study chair". */
export function needItem(needTitle: string): string {
  return String(needTitle ?? "")
    .trim()
    .replace(/^(?:i(?:’m|'m| am)?\s+)?looking for\s+/i, "")
    .replace(/^(?:a|an|the|some|one)\s+/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
}

export interface MatchSummary {
  /** Why it fits, most important first: "study chair", "color: grey". */
  reasons: string[];
  /** Giver's neighborhood. */
  area: string;
  /** "0.8 mi", "about 2 mi" or "same neighborhood". */
  distance: string;
  /** "study chair · Harlem · about 2 mi": ready to follow "Fits because". */
  line: string;
}

/**
 * Turn the server's reason string into display parts.
 * Server format: "Matching chair · about 2 mi away, within 3 mi · matching color: grey · giver describes condition as good".
 */
export function summarizeMatch(match: Pick<Match, "reason" | "needTitle" | "item">): MatchSummary {
  const parts = String(match.reason ?? "").split(" · ").map((part) => part.trim()).filter(Boolean);
  const reasons: string[] = [];
  let distance = "";
  const wanted = needItem(match.needTitle);
  if (wanted) reasons.push(wanted);
  for (const part of parts) {
    const away = part.match(/^about (\d+(?:\.\d+)?) mi away/i);
    if (away) {
      distance = "about " + away[1] + " mi";
    } else if (/^same neighborhood$/i.test(part)) {
      distance = "same neighborhood";
    } else if (/^matching (\w+): (.+)$/i.test(part)) {
      const [, key, value] = part.match(/^matching (\w+): (.+)$/i) as RegExpMatchArray;
      reasons.push(key.toLowerCase() + ": " + value);
    } else if (/^giver describes condition as /i.test(part)) {
      reasons.push(part.replace(/^giver describes condition as /i, "") + " condition");
    } else if (/^matching /i.test(part)) {
      if (!wanted) reasons.push(part.replace(/^matching /i, ""));
    } else if (!/^shared item details$/i.test(part)) {
      reasons.push(part);
    }
  }
  if (!reasons.length) reasons.push("similar details");
  const area = match.item?.area ?? "";
  const line = [reasons[0], area, distance === "same neighborhood" && area ? "" : distance].filter(Boolean).join(" · ");
  return { reasons, area, distance, line };
}
