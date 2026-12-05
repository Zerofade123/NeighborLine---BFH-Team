/*
  FIXTURE MODE, development only. Lets every page be built and reviewed without a backend:
  the API client answers from an in-memory copy of lib/client/fixtures.ts and applies mutations to it.

    /matches?fixtures=maya     signed in as Maya (Harlem, 3 mi), with matches, items and needs
    /board?fixtures=guest      signed out
    /me?fixtures=empty         signed in, nothing posted yet (empty states)
    /matches?fixtures=error    every request fails (error states)
    /matches?fixtures=slow     as maya, each answer takes 1.5 s (loading states)
    /anything?fixtures=off     back to the real API

  The choice is kept in sessionStorage, so it follows you from page to page in the same tab.
  lib/client/api.ts loads this file with a dynamic import guarded by NODE_ENV, so it is never
  part of a production bundle. It simulates the happy paths, not the server's validation.
*/
import { ApiError, type ApiOptions, type ApiTransport } from "./api.ts";
import { buildFixtures, fixtureGuestSession, fixtureSession, type Fixtures } from "./fixtures.ts";
import type { Listing, Need, RequestView, Session } from "./types.ts";

export type FixtureMode = "maya" | "guest" | "empty" | "error" | "slow";
const MODES: FixtureMode[] = ["maya", "guest", "empty", "error", "slow"];
const KEY = "ayllo:fixtures";

let cachedMode: FixtureMode | null | undefined;
let state: Fixtures | null = null;
let session: Session = fixtureSession;

/** The active fixture mode, or null when the real API is used. */
export function fixtureMode(): FixtureMode | null {
  if (typeof window === "undefined") return null;
  if (cachedMode !== undefined) return cachedMode;
  let stored: string | null = null;
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("fixtures");
    if (fromUrl === "off") window.sessionStorage.removeItem(KEY);
    else if (fromUrl) window.sessionStorage.setItem(KEY, fromUrl);
    stored = window.sessionStorage.getItem(KEY);
  } catch {
    stored = null;
  }
  cachedMode = MODES.includes(stored as FixtureMode) ? (stored as FixtureMode) : null;
  return cachedMode;
}

function fresh(mode: FixtureMode): void {
  state = buildFixtures();
  session = mode === "guest" ? fixtureGuestSession : structuredClone(fixtureSession);
  if (mode === "empty") {
    state.matches = [];
    state.mine = { listings: [], requests: [], incoming: [], needs: [], pledges: [] };
    state.blocks = [];
    state.calls = [];
    state.listings = state.listings.filter((listing) => !listing.mine);
    if (session.user) session.user = { ...session.user, area: "", radius: 0 };
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const id = (prefix: string) => prefix + "-" + Math.random().toString(36).slice(2, 10);

function handle(path: string, options: ApiOptions): unknown {
  const data = state as Fixtures;
  const method = options.method ?? "GET";
  // Development fake: request bodies are read loosely on purpose.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body = (options.body ?? {}) as Record<string, any>;
  const parts = path.split("/");
  const now = Date.now();

  if (path === "session") return session;
  if (parts[0] === "auth") {
    if (parts[1] === "sign-out") session = fixtureGuestSession;
    else if (parts[1] === "sign-in") session = structuredClone(fixtureSession);
    return parts[1] === "sign-up" ? { ok: true, needsConfirmation: true } : { ok: true };
  }
  if (path === "listings" && method === "GET") return { listings: data.listings.filter((listing) => listing.status === "available") };
  if (!session.user) throw new ApiError("Sign in to post, ask for an item, or manage your listings.", 401, true);

  if (path === "profile") {
    session = { ...session, user: { ...session.user, area: body.area, radius: body.radius } };
    return { profile: { area: body.area, radius: body.radius } };
  }
  if (path === "mine") return data.mine;
  if (parts[0] === "matches") {
    const open = data.matches.filter((match) => match.item.status === "available");
    if (method === "GET") return { matches: open, unread: open.filter((match) => !match.read).length, delivery: "in-app", aiSuggestionsAvailable: session.aiAvailable };
    if (method === "PATCH") {
      if (body.action === "dismiss") data.matches = data.matches.filter((match) => match.id !== parts[1]);
      else data.matches = data.matches.map((match) => (match.id === parts[1] ? { ...match, read: true } : match));
    }
    return { ok: true };
  }
  if (path === "listings" && method === "POST") {
    if (/\b(gun|weapon|vodka|cigarettes?|pills)\b/i.test(body.title + " " + body.description))
      throw new ApiError("Ayllo can't be used to give or ask for weapons, tasers, explosives, drugs, medication, alcohol or tobacco.", 400);
    const listing: Listing = {
      id: id("lst"), title: body.title, description: body.description, category: body.category, kind: body.kind, condition: body.condition,
      area: body.area, pickup: body.pickup, attributes: body.attributes ?? {}, photos: body.photos ?? [], status: "available", createdAt: now,
      mine: true, name: body.name, handoff: "", callOptIn: false,
    };
    data.listings.unshift(listing);
    data.mine.listings.unshift(listing);
    if (body.kind === "request") {
      const need: Need = { id: id("need"), title: body.title, category: body.category, area: body.area, description: body.description, attributes: body.attributes ?? {}, callOptIn: false, status: "open", reservedListingId: null };
      data.mine.needs.unshift(need);
    }
    return { listing };
  }
  if (parts[0] === "listings" && parts[2] === "requests") {
    const listing = data.listings.find((entry) => entry.id === parts[1]);
    if (!listing || listing.status !== "available") throw new ApiError("This item is no longer available. Refresh the board to see what is still available.", 409);
    let needId: string | null = body.needId && body.needId !== "new" ? body.needId : null;
    let needTitle = data.mine.needs.find((need) => need.id === needId)?.title ?? null;
    if (listing.kind !== "request" && !needId) {
      needId = id("need");
      needTitle = body.needTitle || listing.title;
      data.mine.needs.unshift({ id: needId, title: needTitle as string, category: listing.category, area: listing.area, description: needTitle as string, attributes: {}, callOptIn: false, status: "open", reservedListingId: null });
    }
    const request: RequestView = { id: id("req"), listingId: listing.id, title: listing.title, name: body.name, message: body.message, status: "available", accepted: false, state: "pending", needId, needTitle, expiresAt: now + 48 * 3_600_000, canApprove: true, handoff: "" };
    data.mine.requests = [request, ...data.mine.requests.filter((entry) => entry.listingId !== listing.id)];
    return { ok: true, needId };
  }
  if (parts[0] === "listings" && method === "PATCH") {
    const update = (change: Partial<Listing>) => {
      data.listings = data.listings.map((entry) => (entry.id === parts[1] ? { ...entry, ...change } : entry));
      data.mine.listings = data.mine.listings.map((entry) => (entry.id === parts[1] ? { ...entry, ...change } : entry));
    };
    const incoming = (change: (request: RequestView) => RequestView) => {
      data.mine.incoming = data.mine.incoming.map((request) => (request.listingId === parts[1] ? change(request) : request));
    };
    if (body.action === "handoff") {
      update({ handoff: body.notes });
      incoming((request) => (request.state === "accepted" ? { ...request, handoff: body.notes } : request));
    } else if (body.action === "phone-introductions") {
      if (body.enabled) throw new ApiError("Verify your phone and enable the matching call preference in Phone settings first.", 400);
      update({ callOptIn: false });
    } else if (body.status === "reserved") {
      update({ status: "reserved" });
      incoming((request) => (request.id === body.requestId ? { ...request, state: "accepted", accepted: true, canApprove: false, status: "reserved" } : { ...request, state: request.state === "pending" ? "unavailable" : request.state, canApprove: false, status: "reserved" }));
    } else if (body.status === "available") {
      update({ status: "available", handoff: "" });
      incoming((request) => (request.state === "accepted" || request.state === "unavailable" ? { ...request, state: "pending", accepted: false, canApprove: true, status: "available", handoff: "" } : request));
    } else if (body.status === "given") {
      update({ status: "given" });
      incoming((request) => (request.state === "accepted" ? { ...request, state: "completed", canApprove: false, status: "given" } : { ...request, canApprove: false, status: "given" }));
    }
    return { ok: true };
  }
  if (parts[0] === "requests") {
    data.mine.requests = data.mine.requests.map((request) => (request.id === parts[1] ? { ...request, state: "withdrawn", accepted: false, canApprove: false, handoff: "" } : request));
    return { ok: true };
  }
  if (parts[0] === "needs") {
    const status: Need["status"] | null = body.action === "fulfilled" ? "fulfilled" : body.action === "cancelled" ? "cancelled" : body.action === "reopen" ? "open" : null;
    data.mine.needs = data.mine.needs.map((need) =>
      need.id !== parts[1] ? need : {
        ...need,
        ...(status ? { status, reservedListingId: null } : {}),
        ...(body.action === "details" ? { area: body.area, description: body.description, attributes: body.attributes } : {}),
      },
    );
    return { ok: true };
  }
  if (parts[0] === "safety") {
    if (method === "GET") return { blocks: data.blocks };
    if (method === "PATCH") {
      data.blocks = data.blocks.filter((block) => block.id !== parts[1]);
      return { ok: true };
    }
    if (body.action === "report") return { ok: true, message: "Thank you. Your report is saved for the Ayllo team." };
    const target = data.listings.find((listing) => listing.id === body.targetId);
    const label = target?.name ?? data.mine.incoming.find((request) => request.id === body.targetId)?.name ?? "Neighbor";
    data.blocks.unshift({ id: id("block"), label, created_at: now });
    data.listings = data.listings.filter((listing) => listing.name !== label);
    data.matches = data.matches.filter((match) => match.item.name !== label);
    return { ok: true };
  }
  if (parts[0] === "enrichment") {
    if (body.action === "request-conversation") {
      const answer = String(body.answer ?? "");
      if (/\b(gun|weapon|vodka|cigarettes?|pills)\b/i.test(answer))
        return { available: true, turn: { question: "Ayllo can't help with weapons, tasers, explosives, drugs, medication, alcohol or tobacco. What else can I help you find?", ready: false, fields: { ...body.fields, item: "", details: "" } }, message: "This item can't be requested on Ayllo." };
      const fields = { ...body.fields };
      if (!fields.item) fields.item = answer.replace(/^(?:i\s+(?:need|want)|looking for)\s+/i, "").replace(/[.!?]+$/, "");
      else if (!fields.details) fields.details = answer;
      else if (!fields.pickup) fields.pickup = answer;
      else if (!fields.name) fields.name = answer;
      const question = !fields.details ? "Got it. Anything a neighbor should know, like the size or color?" : !fields.pickup ? "Thanks. When could you pick it up?" : !fields.name ? "Last one: what first name should neighbors see?" : "Thanks, I have everything I need. Check your summary, then publish when you are ready.";
      return { available: true, turn: { question, ready: !!(fields.item && fields.details && fields.pickup && fields.name), fields }, message: "Review what Ayllo understood before publishing." };
    }
    if (body.action === "request-draft") return { available: true, draft: { title: "Looking for " + String(body.notes).slice(0, 60), description: String(body.notes) }, message: "AI draft ready. Check the wording and details before publishing." };
    return { available: true, attributes: { objectType: "chair", size: "", color: "grey", material: "wood", condition: "good" }, message: "Suggestions only. Check each detail before publishing." };
  }
  if (parts[0] === "voice") {
    if (parts[1] === "jobs") return { config: data.phone.config, jobs: data.calls };
    if (parts[1] === "profile" && method === "PATCH") {
      data.phone = { ...data.phone, profile: { ...data.phone.profile, ...body } };
      return { ok: true };
    }
    if (parts[1] === "profile" || parts.length === 1) return data.phone;
    if (parts[1] === "remove-number") {
      data.phone = { ...data.phone, profile: { ...data.phone.profile, verified: false, phoneMasked: "", hasPending: false, pendingMasked: "", recipientConsent: false, giverConsent: false, paused: true } };
      return { ok: true };
    }
    throw new ApiError("Phone verification is not connected yet. No text message has been sent.", 503);
  }
  throw new ApiError("Not found.", 404);
}

/** The transport lib/client/api.ts uses when fixture mode is on, or null. */
export async function fixtureTransport(): Promise<ApiTransport | null> {
  const mode = fixtureMode();
  if (!mode) return null;
  if (!state) fresh(mode);
  return async <T>(path: string, options: ApiOptions): Promise<T> => {
    await wait(mode === "slow" ? 1500 : 120);
    if (mode === "error") throw new ApiError("The service is not ready. Please try again in a moment.", 503);
    return structuredClone(handle(path, options)) as T;
  };
}
