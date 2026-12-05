/*
  Turns the answers of a conversation into a request draft the person reviews before publishing.
  Ported from frontend/request-flow.js (buildDraft, answersFrom). Framework-free.
*/
import { emptyAttributes, guessCategory } from "../categories.ts";
import type { Attributes, CategoryId, CreateListingPayload } from "../types.ts";
import { cleanItem, questions, type TalkAnswers } from "./script.ts";

export const DEFAULT_PICKUP = "Pickup to be agreed privately.";

export interface RequestDraft {
  kind: "request";
  title: string;
  description: string;
  category: CategoryId;
  condition: "Not applicable";
  area: string;
  name: string;
  pickup: string;
  photos: string[];
  callOptIn: boolean;
  attributes: Attributes;
  /** "guided" when it came from a conversation, "typed" when the person wrote it in the form. */
  requestEntryMode: "guided" | "typed";
  /** The raw answers, kept so the conversation can be edited and rebuilt. */
  requestAnswers?: TalkAnswers;
}

export type DraftResult = { draft: RequestDraft; error?: undefined } | { error: string; draft?: undefined };

export interface DraftOptions {
  /** Guess the category from the words. Defaults to guessCategory; pass null to always use "other". */
  guessCategory?: ((text: string) => CategoryId) | null;
}

/**
 * Build the public request from the answers. Never invents preferences: an empty optional
 * answer stays empty, and the pickup line falls back to a neutral sentence.
 * `base` carries values from an earlier draft; its photos and wording are discarded.
 */
export function buildDraft(answers: Partial<TalkAnswers>, base: Record<string, unknown> = {}, options: DraftOptions = {}): DraftResult {
  const item = cleanItem(answers.item)
    .replace(/\s+instead$/i, "")
    .replace(/^(A|An|The|Some)\b/, (word) => word.toLowerCase());
  const error = !item
    ? "Tell us which item you need."
    : !String(answers.area || "").trim()
      ? "Add your neighborhood in My area."
      : !String(answers.name || "").trim()
        ? "Add a first name."
        : "";
  if (error) return { error };
  for (const question of questions) {
    if (String(answers[question.key] || "").trim().length > question.max) return { error: "Please shorten your " + question.key + " answer." };
  }
  const details = String(answers.details || "").trim();
  const description = ["I’m looking for " + item + ".", details && details[0].toUpperCase() + details.slice(1)].filter(Boolean).join(" ");
  const guess = options.guessCategory === undefined ? guessCategory : options.guessCategory;
  return {
    draft: {
      ...base,
      title: ("Looking for " + item).slice(0, 90),
      description,
      area: String(answers.area).trim(),
      name: String(answers.name).trim(),
      pickup: String(answers.pickup || "").trim() || DEFAULT_PICKUP,
      kind: "request",
      category: guess ? guess(item + " " + details) : "other",
      condition: "Not applicable",
      photos: [],
      callOptIn: false,
      attributes: { ...emptyAttributes },
      requestEntryMode: "guided",
      requestAnswers: { item: "", details: "", area: "", pickup: "", name: "", ...answers },
    },
  };
}

/** Recover conversation answers from a draft, e.g. to reopen the conversation or prefill the form. */
export function answersFrom(value: Partial<RequestDraft> = {}, fallbackName = ""): TalkAnswers {
  if (value.requestEntryMode === "guided" && value.requestAnswers) return { ...value.requestAnswers };
  return {
    item: cleanItem(value.title),
    details: value.description || "",
    area: value.area || "",
    pickup: value.pickup === DEFAULT_PICKUP ? "" : value.pickup || "",
    name: value.name || fallbackName,
  };
}

/**
 * What to keep when the person leaves the conversation early: the full draft when the answers
 * allow it, otherwise a partial one for the form to complete.
 */
export function keepDraft(answers: TalkAnswers, base: Record<string, unknown> = {}): RequestDraft {
  const result = buildDraft(answers, base);
  if (result.draft) return result.draft;
  return {
    ...base,
    kind: "request",
    title: answers.item || "",
    description: answers.details || "",
    area: answers.area || "",
    pickup: answers.pickup || "",
    name: answers.name || "",
    category: guessCategory(answers.item + " " + answers.details),
    condition: "Not applicable",
    photos: [],
    callOptIn: false,
    attributes: { ...emptyAttributes },
    requestEntryMode: "typed",
    requestAnswers: { ...answers },
  };
}

/** The exact body for createListing(): the draft without its editing bookkeeping. */
export function toListingPayload(draft: RequestDraft): CreateListingPayload {
  return {
    kind: "request",
    title: draft.title.trim(),
    description: draft.description.trim(),
    category: draft.category,
    condition: "Not applicable",
    name: draft.name.trim(),
    area: draft.area.trim(),
    pickup: draft.pickup.trim() || DEFAULT_PICKUP,
    photos: [],
    attributes: draft.attributes,
    callOptIn: draft.callOptIn === true,
  };
}
