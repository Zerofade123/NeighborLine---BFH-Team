import { test } from "node:test";
import assert from "node:assert/strict";
import { nextStepForStatus } from "../lib/client/next-step.ts";
import { buildFixtures } from "../lib/client/fixtures.ts";
import { statusForListing, statusForMatch, statusForNeed, statusForRequest } from "../lib/client/status.ts";

test("a suggestion and a pending request never promise a reservation", () => {
  const item = { ...buildFixtures().listings[0], status: "available" as const };
  const match = nextStepForStatus(statusForMatch({ item }), "recipient");
  assert.match(match.description, /not a reservation/);
  const pending = nextStepForStatus(statusForRequest({ state: "pending", handoff: "", name: "Maya" }), "recipient");
  assert.equal(pending.title, "Wait for the giver.");
  assert.match(pending.description, /not reserved until the giver accepts/);
});

test("giver next steps follow eligible interest, reservation and pickup", () => {
  const item = { id: "chair", kind: "offer" as const, status: "available" as const, handoff: "" };
  assert.equal(nextStepForStatus(statusForListing(item), "giver").title, "Wait for interested neighbors.");
  const incoming = [{ listingId: item.id, canApprove: true, state: "pending" as const, name: "Maya" }];
  assert.equal(nextStepForStatus(statusForListing(item, incoming), "giver").title, "Choose a recipient.");
  incoming[0].canApprove = false;
  assert.equal(nextStepForStatus(statusForListing(item, incoming), "giver").title, "Wait for interested neighbors.");
  assert.equal(nextStepForStatus(statusForListing({ ...item, status: "reserved" }), "giver").title, "Arrange pickup.");
  assert.equal(nextStepForStatus(statusForListing({ ...item, status: "reserved", handoff: "Library, 2 pm" }), "giver").title, "Complete the handoff.");
});

test("recipient instructions switch only after acceptance and a saved pickup plan", () => {
  const accepted = { state: "accepted" as const, handoff: "", name: "Maya" };
  assert.equal(nextStepForStatus(statusForRequest(accepted), "recipient").title, "Wait for the pickup plan.");
  assert.equal(nextStepForStatus(statusForRequest({ ...accepted, handoff: "Library, 2 pm" }), "recipient").title, "Follow the pickup plan.");
});

test("closed and fulfilled needs never tell people to request or collect an item", () => {
  const closed = nextStepForStatus(statusForNeed({ id: "need", status: "cancelled" }), "recipient");
  assert.equal(closed.title, "This request has ended.");
  const fulfilled = nextStepForStatus(statusForNeed({ id: "need", status: "fulfilled" }), "recipient");
  assert.equal(fulfilled.title, "All done.");
  const expired = nextStepForStatus(statusForRequest({ state: "expired", name: "Maya", handoff: "" }), "recipient");
  assert.equal(expired.title, "This request has ended.");
});
