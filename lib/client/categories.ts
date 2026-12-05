/*
  Fixed vocabularies the forms and filters share with the server:
  categories, conditions, travel radius, matching attributes, report reasons.
  Framework-free, so the conversation engine and the tests can import it.
*/
import type { Attributes, CategoryId, Condition, Radius, ReportReason } from "./types.ts";

export interface Category {
  id: CategoryId;
  label: string;
  /** Name of an icon in components/ayllo/Icon.tsx. */
  icon: "furniture" | "phone" | "clothing" | "books" | "food" | "kitchen" | "kids" | "garden" | "box";
}

/*
  Ayllo speaks first to CUNY students and their neighbors: textbooks, food, laptops and calculators,
  winter coats, dorm and apartment basics. The order below is the order of every category picker.
*/
export const categories: Category[] = [
  { id: "books", label: "Textbooks & books", icon: "books" },
  { id: "food", label: "Food & groceries", icon: "food" },
  { id: "electronics", label: "Phones & electronics", icon: "phone" },
  { id: "clothing", label: "Clothing & shoes", icon: "clothing" },
  { id: "furniture", label: "Furniture & home", icon: "furniture" },
  { id: "kitchen", label: "Kitchen", icon: "kitchen" },
  { id: "kids", label: "Kids & baby", icon: "kids" },
  { id: "garden", label: "Garden & outdoors", icon: "garden" },
  { id: "other", label: "Anything else", icon: "box" },
];

const byId = new Map(categories.map((category) => [category.id as string, category]));

export function categoryLabel(id: string): string {
  return byId.get(id)?.label ?? "Anything else";
}

export function categoryIcon(id: string): Category["icon"] {
  return byId.get(id)?.icon ?? "box";
}

// A request can be for anything. The category is only a label, guessed from the words when nobody picks one.
const categoryWords: [CategoryId, RegExp][] = [
  ["electronics", /\b(phones?|smartphones?|iphones?|cellphones?|laptops?|computers?|macbooks?|chromebooks?|tablets?|ipads?|tvs?|televisions?|monitors?|headphones|chargers?|cameras?|consoles?|speakers?|printers?|keyboards?|calculators?|ti-?8[34])\b/],
  ["clothing", /\b(coats?|jackets?|shirts?|pants|jeans|dress(es)?|shoes|sneakers|boots|clothes|hoodies?|sweaters?|scarf|scarves|gloves)\b/],
  ["books", /\b(books?|textbooks?|novels?|notebooks?|editions?|workbooks?|lab manuals?)\b/],
  ["kids", /\b(strollers?|cribs?|toys?|baby|car seats?|diapers|high chairs?)\b/],
  ["kitchen", /\b(pans?|pots?|plates|dishes|microwaves?|blenders?|toasters?|kettles?|cookware|utensils|rice cookers?|air fryers?)\b/],
  ["food", /\b(food|groceries|grocery|pantry|canned|cans|rice|beans|pasta|cereal|oatmeal|snacks?|meals?|noodles|ramen|soup|produce|vegetables|fruit)\b/],
  ["garden", /\b(plants?|garden|lawn|hoses?|shovels?|planters?)\b/],
  ["furniture", /\b(chairs?|sofas?|couch(es)?|desks?|tables?|beds?|mattress(es)?|shel(f|ves)|dressers?|lamps?|rugs?|mirrors?|cabinets?|bookcases?|futons?|fans?|vacuums?)\b/],
];

/** Guess a category from free text. Returns "other" when no word is recognized. */
export function guessCategory(text: unknown): CategoryId {
  const value = String(text ?? "").toLowerCase();
  return categoryWords.find(([, pattern]) => pattern.test(value))?.[0] ?? "other";
}

export const conditions: Condition[] = ["Like new", "Good", "Well-loved"];

/** Travel distances offered in My area, in miles. 0 is "my neighborhood only". */
export const radiusChoices: Radius[] = [0, 1, 3, 5, 10];

export function radiusLabel(radius: number): string {
  return Number(radius) > 0 ? "Within " + radius + " mi" : "My neighborhood only";
}

/** Short form for the pills of the radius control. */
export function radiusShortLabel(radius: number): string {
  return Number(radius) > 0 ? radius + " mi" : "Neighborhood only";
}

export const emptyAttributes: Attributes = { objectType: "", size: "", color: "", material: "", condition: "" };

export const attributeKeys = ["objectType", "size", "color", "material", "condition"] as const;

export const attributeLabels: Record<keyof Attributes, string> = {
  objectType: "Type",
  size: "Size",
  color: "Color",
  material: "Material",
  condition: "Condition",
};

/** Item types the matcher knows. The server rejects any other value for attributes.objectType. */
export const objectTypes = [
  "chair", "sofa", "desk", "table", "bed", "shelf", "dresser", "lamp", "rug", "mirror", "cabinet",
  "cookware", "dishes", "vacuum", "fan", "phone", "laptop", "tablet", "tv", "monitor", "bike",
  "stroller", "crib", "coat", "shoes", "backpack", "microwave", "book", "food", "calculator",
] as const;

/** Keep only what the server accepts: letters, digits, spaces and hyphens, 40 characters at most. */
export function cleanAttribute(value: string): string {
  return value.replace(/[^A-Za-z0-9\u00C0-\u024F -]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

export const reportReasons: { id: ReportReason; label: string }[] = [
  { id: "unsafe_item", label: "Unsafe item" },
  { id: "misleading", label: "Misleading listing" },
  { id: "harassment", label: "Harassment" },
  { id: "spam", label: "Spam" },
  { id: "other", label: "Something else" },
];

/** Shown wherever a banned item is refused. Mirrors the server list in lib/community/prohibited.ts. */
export const allowedInsteadCopy =
  "Ayllo can't help with weapons, drugs, medication, alcohol or tobacco. Anything else a neighbor could give away is welcome: textbooks, laptops, calculators, winter coats, sealed and unexpired food, furniture, kitchen things, baby gear.";

/** Shown on the Give form when the category is food. Mirrors the rule the server applies to food posts. */
export const foodRuleCopy = "Food must be sealed, unopened and not past its date. No home-cooked or opened food.";

/** Field limits enforced by the server. */
export const limits = {
  title: 90,
  description: 1500,
  name: 50,
  area: 60,
  pickup: 240,
  message: 600,
  messageMin: 5,
  needTitle: 100,
  handoff: 800,
  reportDetails: 600,
  photos: 4,
  photoBytes: 8 * 1024 * 1024,
  photoDataUrl: 1_300_000,
} as const;
