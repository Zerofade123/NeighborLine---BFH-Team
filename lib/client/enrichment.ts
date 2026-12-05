/*
  AI help. Every call counts toward the 10 AI calls per person per day (HTTP 429 when used up),
  needs a signed-in person, and sends `consent: true`: only call these after the person asked for AI help.
  Without an AI provider the server answers `available: false` and the UI continues without AI.
*/
import { post } from "./api.ts";
import type {
  AttributeSuggestionPayload,
  AttributeSuggestionResult,
  ConversationTurnPayload,
  ConversationTurnResult,
  RequestDraftResult,
} from "./types.ts";

/** Marks a refusal of a banned item in a conversation turn. Matches lib/community/api.ts. */
const REFUSAL = /can[’']t be requested on ayllo|can[’']t help with weapons/i;

/**
 * POST /api/enrichment {action:"request-conversation"}: one turn of Talk to Ayllo.
 * `turn: null` means AI could not answer: pause and let the person choose how to continue.
 */
export function requestConversationTurn(payload: ConversationTurnPayload): Promise<ConversationTurnResult> {
  return post<ConversationTurnResult>("enrichment", {
    action: "request-conversation",
    consent: true,
    answer: payload.answer.slice(0, 1000),
    question: payload.question.slice(0, 350),
    fields: payload.fields,
    turn: payload.turn,
    history: payload.history.slice(-14),
  });
}

/** True when a conversation turn is the server refusing a banned item (weapons, drugs, medication, alcohol, tobacco). */
export function isRefusal(result: Pick<ConversationTurnResult, "message" | "turn"> & { refused?: boolean }): boolean {
  if (result.refused === true) return true;
  return REFUSAL.test(result.message ?? "") || REFUSAL.test(result.turn?.question ?? "");
}

/** POST /api/enrichment {action:"request-draft"}: turn typed notes into a title and a description to review. */
export function requestDraft(notes: string): Promise<RequestDraftResult> {
  return post<RequestDraftResult>("enrichment", { action: "request-draft", notes: notes.trim(), consent: true });
}

/** POST /api/enrichment: suggest matching attributes for an item from its title, description and cover photo. */
export function suggestAttributes(payload: AttributeSuggestionPayload): Promise<AttributeSuggestionResult> {
  return post<AttributeSuggestionResult>("enrichment", { ...payload, consent: true });
}
