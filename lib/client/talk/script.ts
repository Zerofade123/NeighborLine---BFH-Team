/*
  Talk to Ayllo: the set questions and the small language rules around them.
  Ported from frontend/request-flow.js. Framework-free.
*/
import type { TalkFields } from "../types.ts";

export type TalkAnswers = TalkFields;
export type TalkFieldKey = keyof TalkFields;

export interface TalkQuestion {
  key: TalkFieldKey;
  question: string;
  /** Longest accepted answer, the same limit the server enforces. */
  max: number;
  required?: boolean;
}

export const questions: TalkQuestion[] = [
  { key: "item", question: "How can I help you today? You can ask for anything, like a phone, a coat or a chair.", max: 90, required: true },
  { key: "details", question: "Anything a neighbor should know, like the size or color? You can say skip.", max: 1000 },
  // Filled from My area, so normally never asked.
  { key: "area", question: "Which neighborhood should I look in? Just the neighborhood, not your address.", max: 60, required: true },
  { key: "pickup", question: "Any pickup preferences, like weekends or help carrying it? You can say skip.", max: 240 },
  { key: "name", question: "Last one: what first name should neighbors see?", max: 50, required: true },
];

export const emptyAnswers: TalkAnswers = { item: "", details: "", area: "", pickup: "", name: "" };

/** A whole answer that means "nothing to add". */
export const skipWords = /^(?:skip|no|nope|none|nothing|flexible|no preference|not really|that'?s it|n\/a|pass)[.!]*$/i;

/** "Actually, I need a phone" or "no, a phone instead": the person changed their mind about the item. Group 1 is the new item. */
export const changeOfMind = /^(?:(?:no|nope|wait|sorry|hmm|oh)[,.! ]+)*(?:actually|instead|i changed my mind|change (?:it|that) to|make (?:it|that))\b[,.! ]*(.+)$/i;

/** Speech recognition and synthesis language. */
export const LANG = "en-US";

/** "I need a sofa." → "a sofa". */
export function cleanItem(value: unknown): string {
  return String(value || "")
    .trim()
    .replace(/^(?:i(?:’m|'m| am)?\s+looking for|looking for|i\s+(?:need|want|would like))\s+/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
}

/** First question, from `from` onward, that still has no answer. Returns questions.length when all are answered. */
export function nextIndex(answers: TalkAnswers, from: number): number {
  let index = from;
  while (index < questions.length && String(answers[questions[index].key] || "").trim()) index++;
  return index;
}

export const OPENING = "How can I help you today? You can ask for anything, like a phone, a coat or a chair.";
export const CLOSING = "Thanks! Here’s your request. Check it, then publish when you’re ready.";
export const acknowledgements = ["Got it. ", "Thanks. ", "Okay. "];
