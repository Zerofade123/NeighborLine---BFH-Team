/* Listings, interest requests and My corner. Shapes: app/api/[...path]/route.ts. */
import { get, patch, post } from "./api.ts";
import type { CreateListingPayload, InterestPayload, InterestResult, Listing, Mine, Ok } from "./types.ts";
import { hideTestData } from "./visible.ts";

/**
 * GET /api/listings: everything available on the board (items and public requests), newest first.
 * Works signed out. Test data is removed.
 */
export async function listListings(signal?: AbortSignal): Promise<Listing[]> {
  const data = await get<{ listings: Listing[] }>("listings", signal);
  return hideTestData(data.listings);
}

/**
 * Find one available listing by id. There is no single-listing endpoint: this reads the board.
 * Returns null when the item has been reserved, given or removed.
 */
export async function getListing(id: string, signal?: AbortSignal): Promise<Listing | null> {
  const listings = await listListings(signal);
  return listings.find((listing) => listing.id === id) ?? null;
}

/**
 * POST /api/listings: publish an item (kind "offer", 1 to 4 JPEG data URLs) or a request (kind "request", no photo).
 * A banned item is refused with a 400 and a message to show as is.
 */
export async function createListing(payload: CreateListingPayload): Promise<Listing> {
  const data = await post<{ listing: Listing }>("listings", {
    ...payload,
    photos: payload.kind === "request" ? [] : payload.photos,
    callOptIn: payload.callOptIn === true,
  });
  return data.listing;
}

/** PATCH /api/listings/:id {status:"reserved", requestId}: the giver chooses one neighbor. */
export function chooseNeighbor(listingId: string, requestId: string): Promise<Ok> {
  return patch<Ok>("listings/" + listingId, { status: "reserved", requestId });
}

/** PATCH /api/listings/:id {status:"available"}: release a reservation, the item returns to the board. */
export function releaseListing(listingId: string): Promise<Ok> {
  return patch<Ok>("listings/" + listingId, { status: "available" });
}

/** PATCH /api/listings/:id {status:"given"}: confirm the handoff. The item leaves the board for good. */
export function confirmGiven(listingId: string): Promise<Ok> {
  return patch<Ok>("listings/" + listingId, { status: "given" });
}

/** PATCH /api/listings/:id {action:"handoff", notes}: save the private pickup plan of a reserved item. */
export function savePickupPlan(listingId: string, notes: string): Promise<Ok> {
  return patch<Ok>("listings/" + listingId, { action: "handoff", notes: notes.trim() });
}

/** PATCH /api/listings/:id {action:"phone-introductions", enabled}: allow or stop calls for one listing. */
export function setListingCalls(listingId: string, enabled: boolean): Promise<Ok> {
  return patch<Ok>("listings/" + listingId, { action: "phone-introductions", enabled });
}

/**
 * POST /api/listings/:id/requests: "I'm interested".
 * For an item, pass needId (an open need) or needId "new" with needTitle. For a public request, pass neither.
 */
export function sendInterest(listingId: string, payload: InterestPayload): Promise<InterestResult> {
  return post<InterestResult>("listings/" + listingId + "/requests", { ...payload, callOptIn: payload.callOptIn === true });
}

/** PATCH /api/requests/:id {action:"withdraw"}: withdraw a request, or release an accepted reservation. */
export function withdrawRequest(requestId: string): Promise<Ok> {
  return patch<Ok>("requests/" + requestId, { action: "withdraw" });
}

/**
 * GET /api/mine: my items, the requests I sent, the requests I received, my needs.
 * Test data is removed unless `keepTestData` is set.
 */
export async function getMine(options: { signal?: AbortSignal; keepTestData?: boolean } = {}): Promise<Mine> {
  const data = await get<Mine>("mine", options.signal);
  if (options.keepTestData) return data;
  return {
    listings: hideTestData(data.listings),
    requests: hideTestData(data.requests),
    incoming: hideTestData(data.incoming),
    needs: hideTestData(data.needs),
    pledges: data.pledges ?? [],
  };
}
