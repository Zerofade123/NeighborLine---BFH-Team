/*
  Fictional fixtures for the development component gallery only. Never use them
  as public board, match, item-detail or landing-listing fallbacks.
  Every record is flagged `sample: true` and must be rendered with the "Example" badge:
  these are illustrations, not real items or real people.

  Ayllo speaks first to CUNY students and their neighbors, so the examples are what a student
  gives and needs: textbooks (with the course and the edition), sealed food, a calculator, a winter
  coat, dorm and apartment basics. Areas mix CUNY campuses with NYC neighborhoods, and every
  pickup is at a public spot.

  Photos are the stock photographs in public/images, detail crops in public/demo, and three
  illustrations in public/demo (textbook, pantry box, calculator) where no photograph exists.
*/
import type { Listing, Match } from "./types.ts";

const POSTED = Date.UTC(2026, 10, 28, 15, 0, 0);
const HOUR = 3_600_000;

function example(
  id: string,
  kind: Listing["kind"],
  fields: Pick<Listing, "title" | "description" | "category" | "condition" | "area" | "name" | "pickup"> & { photos?: string[]; hoursAgo: number; attributes?: Listing["attributes"] },
): Listing {
  const { photos = [], hoursAgo, attributes = {}, ...rest } = fields;
  return {
    id,
    kind,
    ...rest,
    photos,
    attributes,
    status: "available",
    createdAt: POSTED - hoursAgo * HOUR,
    mine: false,
    sample: true,
  };
}

/** CUNY campuses offered as areas next to the neighborhoods. */
export const campusAreas = ["BMCC", "Hunter College", "Brooklyn College", "Queens College", "City College"];

/** Example items to pick up. */
export const exampleItems: Listing[] = [
  example("example-textbook", "offer", {
    title: "Calculus: Early Transcendentals, 8th edition",
    description: "The textbook for Calculus I (MAT 301). Used for one semester: a little highlighting in chapters 2 and 3, no missing pages. The online access code has been used.",
    category: "books",
    condition: "Good",
    area: "BMCC",
    name: "Amira",
    pickup: "Weekdays between classes, at the library entrance at 199 Chambers Street.",
    photos: ["/demo/textbook.svg"],
    attributes: { objectType: "book" },
    hoursAgo: 2,
  }),
  example("example-pantry", "offer", {
    title: "Sealed pantry box: rice, beans, pasta",
    description: "One box of shelf-stable food, all sealed and unopened: two bags of rice, four cans of black beans, three boxes of pasta, oatmeal. Every best-by date is in 2027.",
    category: "food",
    condition: "Not applicable",
    area: "Hunter College",
    name: "Grace",
    pickup: "Tuesday or Thursday afternoon, in the lobby of the West Building on Lexington Avenue.",
    photos: ["/demo/pantry-box.svg"],
    hoursAgo: 4,
  }),
  example("example-chair", "offer", {
    title: "Grey reading chair",
    description: "A comfortable chair for a desk or a reading corner. Woven grey fabric, solid wooden legs, no wobble. Gently used in a smoke-free home.",
    category: "furniture",
    condition: "Good",
    area: "Harlem",
    name: "Maya",
    pickup: "Weekday evenings. Meet in the lobby, it is light enough to carry.",
    photos: ["/images/chair.jpg", "/demo/chair-back.jpg", "/demo/chair-legs.jpg"],
    attributes: { objectType: "chair", color: "grey" },
    hoursAgo: 6,
  }),
  example("example-calculator", "offer", {
    title: "TI-84 Plus graphing calculator",
    description: "Works perfectly, with fresh batteries and the slide cover. Good for precalculus and statistics. My name is written inside the cover.",
    category: "electronics",
    condition: "Good",
    area: "City College",
    name: "Daniel",
    pickup: "Any weekday before 5 pm, by the main gate on Convent Avenue.",
    photos: ["/demo/calculator.svg"],
    hoursAgo: 9,
  }),
  example("example-shirts", "offer", {
    title: "Everyday T-shirts, size M",
    description: "Eight plain cotton T-shirts in white, black, red and mustard. Washed and folded. Take all or just a few.",
    category: "clothing",
    condition: "Good",
    area: "Brooklyn College",
    name: "Chris",
    pickup: "Sunday afternoon, near the Flatbush Avenue station entrance.",
    photos: ["/images/clothing.jpg"],
    hoursAgo: 20,
  }),
  example("example-sofa", "offer", {
    title: "Green velvet sofa, three seats",
    description: "Deep green velvet sofa with two bolster cushions. About 84 inches wide. One small mark on the left arm, otherwise in great shape. Good for a shared apartment.",
    category: "furniture",
    condition: "Good",
    area: "Astoria",
    name: "Lena",
    pickup: "Saturday morning. Bring a friend and a van: third floor with an elevator.",
    photos: ["/images/sofa.jpg", "/demo/sofa-arm.jpg"],
    attributes: { objectType: "sofa", color: "green" },
    hoursAgo: 26,
  }),
  example("example-books", "offer", {
    title: "Poetry paperback and a blank notebook",
    description: "A poetry collection read once for an English elective, plus an unused dotted notebook.",
    category: "books",
    condition: "Like new",
    area: "Jackson Heights",
    name: "Rosa",
    pickup: "After 6 pm, in front of the library on 81st Street.",
    photos: ["/images/books.jpg"],
    attributes: { objectType: "book" },
    hoursAgo: 31,
  }),
];

/** Example requests from neighbors ("Neighbors asking"). Requests never have photos. */
export const exampleRequests: Listing[] = [
  example("example-ask-calculator", "request", {
    title: "Looking for a graphing calculator",
    description: "I’m looking for a graphing calculator, a TI-84 or similar, for precalculus (MAT 206). I only need it until finals in May.",
    category: "electronics",
    condition: "Not applicable",
    area: "Queens College",
    name: "Sam",
    pickup: "On campus any weekday, by the library.",
    hoursAgo: 3,
  }),
  example("example-ask-coat", "request", {
    title: "Looking for a winter coat, size M",
    description: "I’m looking for a winter coat, size M. Any color. It is my first winter in New York, so warm matters more than style.",
    category: "clothing",
    condition: "Not applicable",
    area: "Brooklyn College",
    name: "Jo",
    pickup: "I can meet on campus any day after 5 pm.",
    hoursAgo: 7,
  }),
  example("example-ask-laptop", "request", {
    title: "Looking for a laptop for classes",
    description: "I’m looking for a laptop for classes. Mine stopped charging. Anything that runs a browser and a word processor would get me through the semester.",
    category: "electronics",
    condition: "Not applicable",
    area: "Mott Haven",
    name: "Alex",
    pickup: "Pickup to be agreed privately, in a public place.",
    hoursAgo: 12,
  }),
  example("example-ask-chair", "request", {
    title: "Looking for a study chair",
    description: "I’m looking for a study chair. My room is small, so something compact would be perfect.",
    category: "furniture",
    condition: "Not applicable",
    area: "Washington Heights",
    name: "Elena",
    pickup: "Evenings and weekends work best for me.",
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
  spoken: "I need the calculus textbook for MAT 301.",
  reply: "Got it. I’ll watch new posts near BMCC for you.",
  distance: "0.8 mi",
  match: {
    id: "example-match-textbook",
    needId: "example-need-textbook",
    needTitle: "Looking for a calculus textbook",
    score: 88,
    label: "Strong match",
    reason: "Matching book · about 1 mi away, within 3 mi · giver describes condition as good",
    read: false,
    createdAt: POSTED,
    item: exampleItems[0],
  },
};
