/*
  Demo content shown to people when the real board is empty or still loading, and on the landing page.
  Every record is flagged `sample: true` and must be rendered with the "Example" badge:
  these are illustrations, not real items or real people. Photos are the stock photographs in
  public/images and detail crops in public/demo. Neighborhoods are real NYC neighborhoods that
  the matcher knows (lib/community/places.ts).
*/
import type { Listing, Match } from "./types.ts";

const POSTED = Date.UTC(2026, 10, 28, 15, 0, 0);
const HOUR = 3_600_000;

function example(
  id: string,
  kind: Listing["kind"],
  fields: Pick<Listing, "title" | "description" | "category" | "condition" | "area" | "name" | "pickup"> & { photos?: string[]; hoursAgo: number },
): Listing {
  const { photos = [], hoursAgo, ...rest } = fields;
  return {
    id,
    kind,
    ...rest,
    photos,
    attributes: {},
    status: "available",
    createdAt: POSTED - hoursAgo * HOUR,
    mine: false,
    sample: true,
  };
}

/** Example items to pick up. */
export const exampleItems: Listing[] = [
  example("example-chair", "offer", {
    title: "Grey reading chair",
    description: "A comfortable chair for a desk or a reading corner. Woven grey fabric, solid wooden legs, no wobble. Gently used in a smoke-free home.",
    category: "furniture",
    condition: "Good",
    area: "Harlem",
    name: "Maya",
    pickup: "Weekday evenings. Meet in the lobby, it is light enough to carry.",
    photos: ["/images/chair.jpg", "/demo/chair-back.jpg", "/demo/chair-legs.jpg"],
    hoursAgo: 2,
  }),
  example("example-sofa", "offer", {
    title: "Green velvet sofa, three seats",
    description: "Deep green velvet sofa with two bolster cushions. About 84 inches wide. One small mark on the left arm, otherwise in great shape.",
    category: "furniture",
    condition: "Good",
    area: "Astoria",
    name: "Daniel",
    pickup: "Saturday morning. Bring a friend and a van: third floor with an elevator.",
    photos: ["/images/sofa.jpg", "/demo/sofa-arm.jpg"],
    hoursAgo: 5,
  }),
  example("example-books", "offer", {
    title: "Poetry paperback and a blank notebook",
    description: "A poetry collection read once, plus an unused dotted notebook. Happy to add a few more paperbacks if you like poetry.",
    category: "books",
    condition: "Like new",
    area: "Jackson Heights",
    name: "Amira",
    pickup: "After 6 pm, in front of the library on 81st Street.",
    photos: ["/images/books.jpg"],
    hoursAgo: 9,
  }),
  example("example-shirts", "offer", {
    title: "Everyday T-shirts, size M",
    description: "Eight plain cotton T-shirts in white, black, red and mustard. Washed and folded. Take all or just a few.",
    category: "clothing",
    condition: "Good",
    area: "Bushwick",
    name: "Chris",
    pickup: "Sunday afternoon near the Myrtle-Wyckoff station.",
    photos: ["/images/clothing.jpg"],
    hoursAgo: 20,
  }),
  example("example-garden", "offer", {
    title: "Hand trowel and pruning snips",
    description: "A sturdy green trowel and a pair of snips, enough to start a window box or a community garden plot.",
    category: "garden",
    condition: "Well-loved",
    area: "Park Slope",
    name: "Rosa",
    pickup: "Any morning before 10, by the garden gate on 6th Avenue.",
    photos: ["/images/plant.jpg"],
    hoursAgo: 26,
  }),
];

/** Example requests from neighbors ("Neighbors asking"). Requests never have photos. */
export const exampleRequests: Listing[] = [
  example("example-ask-chair", "request", {
    title: "Looking for a study chair",
    description: "I’m looking for a study chair. Starting classes in January and my room is small, so something compact would be perfect.",
    category: "furniture",
    condition: "Not applicable",
    area: "Washington Heights",
    name: "Alex",
    pickup: "Evenings and weekends work best for me.",
    hoursAgo: 3,
  }),
  example("example-ask-coat", "request", {
    title: "Looking for a winter coat, size M",
    description: "I’m looking for a winter coat, size M. Any color. Warm matters more than style.",
    category: "clothing",
    condition: "Not applicable",
    area: "Flatbush",
    name: "Jo",
    pickup: "I can come to you any day after 5 pm.",
    hoursAgo: 7,
  }),
  example("example-ask-phone", "request", {
    title: "Looking for a used phone",
    description: "I’m looking for a used phone. Mine stopped charging. Any smartphone that holds a charge would help.",
    category: "electronics",
    condition: "Not applicable",
    area: "Mott Haven",
    name: "Sam",
    pickup: "Pickup to be agreed privately.",
    hoursAgo: 12,
  }),
  example("example-ask-crib", "request", {
    title: "Looking for a crib",
    description: "I’m looking for a crib. Baby due in March. A mattress is not needed, we have one.",
    category: "kids",
    condition: "Not applicable",
    area: "Sunset Park",
    name: "Elena",
    pickup: "Weekends. My brother can help carry it.",
    hoursAgo: 30,
  }),
];

export const exampleListings: Listing[] = [...exampleItems, ...exampleRequests];

export function findExample(id: string): Listing | undefined {
  return exampleListings.find((listing) => listing.id === id);
}

/** True for ids that belong to demo content: never send them to the API. */
export function isExampleId(id: string): boolean {
  return id.startsWith("example-");
}

/**
 * The scripted demo of the landing hero: a spoken need appears as a caption,
 * then this match card slides in. Illustration only.
 */
export const exampleDemo: { spoken: string; reply: string; match: Match; distance: string } = {
  spoken: "I need a study chair for my room.",
  reply: "Got it. I’ll watch new posts near Harlem for you.",
  distance: "0.8 mi",
  match: {
    id: "example-match-chair",
    needId: "example-need-chair",
    needTitle: "Looking for a study chair",
    score: 86,
    label: "Strong match",
    reason: "Matching chair · about 1 mi away, within 3 mi · giver describes condition as good",
    read: false,
    createdAt: POSTED,
    item: exampleItems[0],
  },
};
