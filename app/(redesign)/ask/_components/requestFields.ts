/*
  The editable request shared by /ask and /ask/talk: the conversation answers plus a category,
  validated per field, turned into a RequestDraft with buildDraft, and handed over sessionStorage
  when a signed-out person goes to sign in before posting.
*/
import { categories, guessCategory, limits } from "@/lib/client/categories";
import { answersFrom, buildDraft, DEFAULT_PICKUP, type RequestDraft } from "@/lib/client/talk/draft";
import { cleanItem } from "@/lib/client/talk/script";
import type { CategoryId } from "@/lib/client/types";

export interface RequestFields {
  item: string;
  details: string;
  area: string;
  pickup: string;
  name: string;
  /** Picked by the person, or "" to follow the item. */
  category: CategoryId | "";
}

export type FieldKey = keyof RequestFields;
export type FieldErrors = Partial<Record<FieldKey, string>>;

/** Server limits for each field. Details follow the conversation limit (1000), under the description limit. */
export const fieldMax: Record<Exclude<FieldKey, "category">, number> = {
  item: limits.title - "Looking for ".length,
  details: 1000,
  area: limits.area,
  pickup: limits.pickup,
  name: limits.name,
};

export const emptyFields: RequestFields = { item: "", details: "", area: "", pickup: "", name: "", category: "" };

export function categoryFor(fields: RequestFields): CategoryId {
  if (fields.category) return fields.category;
  return guessCategory(fields.item + " " + fields.details);
}

export function isCategory(value: string): value is CategoryId {
  return categories.some((category) => category.id === value);
}

/** One message per field that would stop the request from posting. */
export function validateFields(fields: RequestFields): FieldErrors {
  const errors: FieldErrors = {};
  if (!cleanItem(fields.item)) errors.item = "Say which item you need.";
  if (!fields.area.trim()) errors.area = "Add your campus or neighborhood.";
  if (!fields.name.trim()) errors.name = "Add the first name neighbors will see.";
  for (const key of Object.keys(fieldMax) as (keyof typeof fieldMax)[]) {
    if (fields[key].trim().length > fieldMax[key]) errors[key] = "Keep it under " + fieldMax[key] + " characters.";
  }
  return errors;
}

/** The draft to publish, or the first problem. */
export function draftFrom(fields: RequestFields, entryMode: RequestDraft["requestEntryMode"]): { draft: RequestDraft; error?: undefined } | { error: string; draft?: undefined } {
  const result = buildDraft({ item: fields.item, details: fields.details, area: fields.area, pickup: fields.pickup, name: fields.name });
  if (!result.draft) return { error: result.error };
  return { draft: { ...result.draft, category: categoryFor(fields), requestEntryMode: entryMode } };
}

/** Fields from a draft that the conversation produced (complete or partial). */
export function fieldsFromDraft(draft: RequestDraft): RequestFields {
  const answers = answersFrom(draft);
  return {
    item: cleanItem(answers.item).replace(/^looking for\s+/i, ""),
    details: answers.details,
    area: answers.area,
    pickup: answers.pickup === DEFAULT_PICKUP ? "" : answers.pickup,
    name: answers.name,
    // The draft's category is only a guess from the words: keep following the item while it is edited.
    category: "",
  };
}

/** The public title neighbors will read. */
export function titleFor(fields: RequestFields): string {
  const item = cleanItem(fields.item);
  return item ? ("Looking for " + item).slice(0, limits.title) : "";
}

/** "I'm looking for a calculator. A graphing one for MAT 201." → "A graphing one for MAT 201." */
export function stripLookingFor(text: string): string {
  return text.replace(/^\s*(?:hi[,!.]?\s+)?i(?:’|')?m\s+looking\s+for\s+[^.!?]*[.!?]\s*/i, "").trim();
}

const HANDOFF_KEY = "ayllo:ask-handoff";

/** Keep the request in this tab while the person signs in. */
export function saveHandoff(fields: RequestFields): void {
  try {
    window.sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(fields));
  } catch {
    // Private mode or storage full: the person types it again.
  }
}

/** Take back a request saved before sign-in, once. */
export function takeHandoff(): RequestFields | null {
  try {
    const raw = window.sessionStorage.getItem(HANDOFF_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(HANDOFF_KEY);
    const value = JSON.parse(raw) as Partial<RequestFields>;
    const fields: RequestFields = { ...emptyFields };
    for (const key of ["item", "details", "area", "pickup", "name"] as const) fields[key] = typeof value[key] === "string" ? value[key] : "";
    fields.category = typeof value.category === "string" && isCategory(value.category) ? value.category : "";
    return fields.item || fields.details ? fields : null;
  } catch {
    return null;
  }
}
