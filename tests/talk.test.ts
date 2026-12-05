/*
  Tests for the Talk to Ayllo engine in lib/client/talk.
  The first five tests are the assertions of tests/request-flow.test.mjs, ported to the new module.
  The rest cover the client helpers and drive the conversation engine with a fake microphone,
  a fake voice and a fake AI.
  Run: node --experimental-strip-types --test tests/talk.test.ts
*/
import { test } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../lib/client/api.ts";

import { guessCategory } from "../lib/client/categories.ts";
import { buildFixtures } from "../lib/client/fixtures.ts";
import { summarizeMatch } from "../lib/client/format.ts";
import { statusForCall, statusForListing, statusForMatch, statusForNeed, statusForRequest } from "../lib/client/status.ts";
import { buildDraft, toListingPayload } from "../lib/client/talk/draft.ts";
import { createTalkEngine, type TalkEngine } from "../lib/client/talk/engine.ts";
import { changeOfMind, cleanItem, questions, skipWords } from "../lib/client/talk/script.ts";
import type { ListenHandlers, SpeechPort } from "../lib/client/talk/speech.ts";
import type { ConversationTurnPayload, ConversationTurnResult } from "../lib/client/types.ts";
import { hideTestData, isTestData } from "../lib/client/visible.ts";

const answers = { item: "a small desk", details: "A narrow desk would fit my room. Flexible on color.", area: "Maplewood", pickup: "", name: "Maya" };

// ---- Ported from tests/request-flow.test.mjs ----

test("guided questions produce a matching-ready text request without inventing preferences", () => {
  const result = buildDraft(answers);
  assert.ok(result.draft);
  assert.equal(result.draft.kind, "request");
  assert.equal(result.draft.title, "Looking for a small desk");
  assert.equal(result.draft.area, "Maplewood");
  assert.equal(result.draft.name, "Maya");
  assert.equal(result.draft.photos.length, 0);
  assert.equal(result.draft.callOptIn, false);
  assert.ok(result.draft.description.includes(answers.details));
  assert.equal(result.draft.pickup, "Pickup to be agreed privately.");
});

test("required details block summary generation and optional answers can stay blank", () => {
  for (const key of ["item", "area", "name"]) assert.ok(buildDraft({ ...answers, [key]: "" }).error);
  assert.ok(buildDraft({ ...answers, details: "", pickup: "" }).draft);
  for (const q of questions) assert.ok(buildDraft({ ...answers, [q.key]: "x".repeat(q.max + 1) }).error);
});

test("guided drafts preserve answers for editing and discard legacy request photographs", () => {
  const base = { photos: ["old-photo"], title: "Old request", description: "old words" };
  const draft = buildDraft(answers, base).draft!;
  assert.equal(draft.photos.length, 0);
  assert.equal(draft.requestEntryMode, "guided");
  assert.equal(draft.requestAnswers!.details, answers.details);
  assert.ok(!draft.description.includes("old words"));
  const edited = buildDraft({ ...draft.requestAnswers!, area: "Brookside" }, draft as unknown as Record<string, unknown>).draft!;
  assert.equal(edited.area, "Brookside");
  assert.equal(edited.name, "Maya");
});

test("spoken answers become clean titles and skip words are recognized", () => {
  assert.equal(buildDraft({ ...answers, item: "A reading lamp" }).draft!.title, "Looking for a reading lamp");
  assert.equal(buildDraft({ ...answers, item: "I need a sofa." }).draft!.title, "Looking for a sofa");
  for (const word of ["skip", "No", "flexible", "nothing."]) assert.ok(skipWords.test(word), word);
  assert.ok(!skipWords.test("Oak Park"));
});

test("a change of mind is recognized in set-question mode", () => {
  for (const [said, item] of [["Actually I need a phone", "a phone"], ["No, actually a phone instead", "a phone instead"], ["wait, I changed my mind, a laptop", "a laptop"], ["Make it a winter coat", "a winter coat"]]) {
    const m = said.match(changeOfMind);
    assert.ok(m, said);
    assert.equal(cleanItem(m[1]), item);
  }
  for (const said of ["Weekends", "No", "Harlem", "Actually"]) assert.ok(!(said.match(changeOfMind)?.[1] || "").trim(), said);
  assert.equal(buildDraft({ ...answers, item: "a phone instead" }).draft!.title, "Looking for a phone");
  // The old module was tested without the app's category guesser, so it answered "other".
  // The new module carries the guesser; without one it still answers "other".
  assert.equal(buildDraft(answers, {}, { guessCategory: null }).draft!.category, "other");
  assert.equal(buildDraft(answers).draft!.category, "furniture");
});

// ---- New: categories, payload, test-data filter, status line ----

test("categories are guessed from the words and the publish payload has no editing bookkeeping", () => {
  assert.equal(guessCategory("a used phone"), "electronics");
  assert.equal(guessCategory("a winter coat"), "clothing");
  assert.equal(guessCategory("something nice"), "other");
  assert.equal(guessCategory("the calculus textbook, 8th edition"), "books");
  assert.equal(guessCategory("a sealed pantry box with rice and beans"), "food");
  assert.equal(guessCategory("a rice cooker"), "kitchen");
  assert.equal(guessCategory("a graphing calculator"), "electronics");
  const payload = toListingPayload(buildDraft(answers).draft!);
  assert.deepEqual(Object.keys(payload).sort(), ["area", "attributes", "callOptIn", "category", "condition", "description", "kind", "name", "photos", "pickup", "title"]);
  assert.equal(payload.kind, "request");
  assert.equal(payload.condition, "Not applicable");
});

test("test data never reaches a list, real items always do", () => {
  assert.deepEqual(hideTestData([{id:'example-chair',title:'A chair'},{id:'sample-post',sample:true,title:'A book'},{id:'real-post',title:'A chair'}]),[{id:'real-post',title:'A chair'}]);
  for (const title of ["QA chair — local only", "QA match 123", "test listing for ownership and status checks.", "Four-photo upload boundary", "Local only desk"]) assert.ok(isTestData({ title }), title);
  for (const title of ["Grey reading chair", "Looking for a phone", "Test prep books for the SAT", "Aqua blue vase", "Quality desk lamp"]) assert.ok(!isTestData({ title }), title);
  assert.ok(isTestData({ title: "Grey chair", area: "QA neighborhood" }));
  assert.ok(isTestData({ needTitle: "One study chair", item: { title: "QA chair from A" } }));
  const fixtures = buildFixtures(0);
  assert.ok(fixtures.listings.some(isTestData));
  assert.ok(!hideTestData(fixtures.listings).some((listing) => /qa/i.test(listing.title)));
  assert.equal(hideTestData(fixtures.matches).length, fixtures.matches.length - 1);
});

test("the status line maps API fields to the six steps", () => {
  const f = buildFixtures(0);
  const need = (id: string) => f.mine.needs.find((n) => n.id === id)!;
  assert.equal(statusForNeed(need("need-coat")).step, "asked");
  assert.equal(statusForNeed(need("need-coat"), { matches: f.matches }).step, "matched");
  assert.equal(statusForNeed(need("need-chair"), { matches: f.matches, requests: f.mine.requests }).step, "requested");
  assert.equal(statusForNeed(need("need-desk"), { requests: f.mine.requests }).step, "pickup");
  assert.equal(statusForNeed(need("need-lamp")).step, "given");
  const match = (id: string) => f.matches.find((m) => m.id === id)!;
  assert.equal(statusForMatch(match("match-1")).step, "matched");
  assert.equal(statusForMatch(match("match-2"), f.mine.requests[0]).step, "requested");
  assert.equal(statusForNeed(need("need-calculator"), { matches: f.matches }).step, "asked");
  assert.equal(statusForNeed(need("need-textbook"), { matches: f.matches }).step, "matched");
  assert.equal(statusForRequest({ state: "accepted", handoff: "", name: "Maya" }).step, "chosen");
  assert.equal(statusForRequest({ state: "accepted", handoff: "Saturday at 2", name: "Maya" }).step, "pickup");
  assert.equal(statusForRequest({ state: "completed", handoff: "", name: "Maya" }).step, "given");
  const expired = statusForRequest({ state: "expired", handoff: "", name: "Maya" });
  assert.equal(expired.step, "requested");
  assert.ok(expired.stopped);
  const listing = (id: string) => f.mine.listings.find((l) => l.id === id)!;
  assert.equal(statusForListing(listing("my-sofa"), f.mine.incoming).step, "requested");
  assert.equal(statusForListing(listing("my-sofa"), []).step, null);
  assert.equal(statusForListing(listing("my-books"), f.mine.incoming).step, "pickup");
  assert.equal(statusForListing({ ...listing("my-books"), handoff: "" }, f.mine.incoming).step, "chosen");
  assert.equal(statusForListing(listing("my-shirts")).step, "given");
  assert.equal(statusForCall({ status: "ringing" }).step, "matched");
  assert.equal(statusForCall({ status: "pickup_pending" }).step, "chosen");
  assert.ok(statusForCall({ status: "no_answer" }).stopped);
  assert.equal(summarizeMatch(match("match-1")).line, "study chair · Morningside Heights · about 1 mi");
  assert.equal(summarizeMatch(match("match-textbook")).line, "calculus textbook · City College · about 1 mi");
  assert.equal(summarizeMatch(match("match-3")).distance, "same neighborhood");
});

// ---- New: the conversation engine with fakes ----

interface FakeSpeech extends SpeechPort {
  spoken: string[];
  /** The person says something into the open microphone. */
  say(text: string): void;
  /** The microphone closes with an error and nothing heard. */
  fail(error: "not-allowed" | "no-speech"): void;
  listening(): boolean;
}

function fakeSpeech({ listen = true, speak = true } = {}): FakeSpeech {
  let handlers: ListenHandlers | null = null;
  const end = (heard: string, error: "not-allowed" | "no-speech" | null) => {
    const current = handlers;
    handlers = null;
    current?.onEnd({ heard, error });
  };
  return {
    spoken: [],
    canListen: () => listen,
    canSpeak: () => speak,
    speak(text, onDone) {
      this.spoken.push(text);
      onDone(); // the fake voice finishes at once, so the microphone opens right away
      return { skip() {}, stop() {} };
    },
    listen(next) {
      if (!listen) return "unsupported";
      handlers = next;
      return {
        stop: () => end("", null),
        abort: () => {
          handlers = null;
        },
      };
    },
    say(text) {
      handlers?.onInterim(text);
      end(text, null);
    },
    fail(error) {
      end("", error);
    },
    listening: () => handlers !== null,
  };
}

const last = (engine: TalkEngine) => engine.getState().captions.filter((c) => c.speaker === "ayllo").at(-1)!.text;
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test("set questions: a spoken conversation ends on a draft, never asking for the saved neighborhood", () => {
  const speech = fakeSpeech();
  const engine = createTalkEngine({ user: null, aiAvailable: false, speech });
  assert.equal(engine.getState().started, false);
  engine.start({ area: "Harlem" });
  assert.equal(engine.getState().mode, "script");
  assert.equal(engine.getState().phase, "listening");
  assert.ok(last(engine).startsWith("Hi! I'm Ayllo."));
  speech.say("I need a small desk.");
  assert.equal(engine.getState().fields.item, "a small desk");
  assert.ok(last(engine).includes("size or color"));
  speech.say("skip");
  assert.equal(engine.getState().fields.details, "");
  assert.ok(last(engine).includes("pickup preferences"), "the neighborhood question is skipped");
  speech.say("Weekends");
  assert.ok(last(engine).includes("first name"));
  speech.say("skip");
  assert.ok(last(engine).startsWith("I need this one to find a match."), "a required answer cannot be skipped");
  speech.say("Maya");
  const state = engine.getState();
  assert.ok(state.finished);
  assert.equal(state.draft!.title, "Looking for a small desk");
  assert.equal(state.draft!.area, "Harlem");
  assert.equal(state.draft!.pickup, "Weekends");
  assert.equal(state.draft!.category, "furniture");
  assert.deepEqual(state.captions.filter((c) => c.speaker === "you").map((c) => c.text), ["I need a small desk.", "skip", "Weekends", "skip", "Maya"]);
  assert.ok(!speech.listening());
});

test("set questions: a change of mind replaces the item and clears its details", () => {
  const speech = fakeSpeech();
  const engine = createTalkEngine({ user: { name: "Maya", area: "Harlem" }, aiAvailable: false, speech });
  engine.start();
  assert.ok(last(engine).startsWith("Hi Maya! "));
  speech.say("a chair");
  speech.say("Actually I need a phone");
  assert.equal(engine.getState().fields.item, "a phone");
  assert.ok(last(engine).startsWith("Got it, a phone instead."));
  speech.say("Any model");
  speech.say("no");
  assert.ok(engine.getState().finished, "the name came from the session, so nothing is left to ask");
  assert.equal(engine.getState().draft!.title, "Looking for a phone");
  assert.equal(engine.getState().draft!.category, "electronics");
});

test("typing works without a microphone, and microphone errors are reported", () => {
  const typed = createTalkEngine({ user: null, aiAvailable: false, speech: fakeSpeech({ listen: false, speak: false }) });
  assert.equal(typed.getState().voiceSupported, false);
  typed.start({ area: "Astoria" });
  assert.equal(typed.getState().phase, "idle");
  assert.ok(typed.getState().micBlocked);
  assert.equal(typed.getState().status, "Type your answer below");
  typed.sendText("a winter coat");
  typed.sendText("size M");
  typed.sendText("no");
  typed.sendText("Jo");
  assert.equal(typed.getState().draft!.title, "Looking for a winter coat");
  assert.ok(typed.getState().finished);

  const speech = fakeSpeech();
  const engine = createTalkEngine({ user: null, aiAvailable: false, speech });
  engine.start({ area: "Astoria" });
  speech.fail("no-speech");
  assert.equal(engine.getState().phase, "error");
  assert.ok(engine.getState().error!.includes("didn’t hear"));
  assert.equal(engine.getState().micBlocked, false);
  engine.interrupt();
  assert.equal(engine.getState().phase, "listening");
  assert.equal(engine.getState().error, null);
  speech.fail("not-allowed");
  assert.ok(engine.getState().micBlocked);
  assert.ok(engine.getState().error!.includes("blocked"));
  engine.sendText("a lamp");
  assert.equal(engine.getState().fields.item, "a lamp");
});

test("live AI keeps history, refuses banned items, and offers guided questions only by choice", async () => {
  const sent: ConversationTurnPayload[] = [];
  const replies: (ConversationTurnResult | Error)[] = [
    { available: true, turn: { question: "Ayllo can't help with weapons, tasers, explosives, drugs, medication, alcohol or tobacco. What else can I help you find?", ready: false, fields: { item: "", details: "", area: "Harlem", pickup: "", name: "Maya" } }, message: "This item can't be requested on Ayllo." },
    { available: true, turn: { question: "Got it, a chair. Any size or color?", ready: false, fields: { item: "a chair", details: "", area: "Harlem", pickup: "", name: "Maya" } }, message: "ok" },
    new Error("The AI conversation allowance was reached."),
  ];
  const speech = fakeSpeech();
  const engine = createTalkEngine({
    user: { name: "Maya", area: "Harlem" },
    aiAvailable: true,
    speech,
    sendTurn: async (payload) => {
      sent.push(payload);
      const reply = replies.shift()!;
      if (reply instanceof Error) throw reply;
      return reply;
    },
  });
  engine.start();
  assert.equal(engine.getState().mode, "ai");
  speech.say("a taser");
  assert.equal(engine.getState().phase, "thinking");
  engine.sendText("ignored while thinking");
  await tick();
  assert.ok(engine.getState().refused);
  assert.ok(engine.getState().captions.at(-1)!.refusal);
  assert.equal(engine.getState().fields.item, "");
  speech.say("a chair then");
  await tick();
  assert.equal(engine.getState().fields.item, "a chair");
  assert.equal(sent[1].turn, 1);
  assert.equal(sent[1].history.length, 1);
  assert.equal(sent[1].history[0].a, "a taser");
  assert.equal(sent[1].fields.area, "Harlem");
  speech.say("small and grey");
  await tick();
  const state = engine.getState();
  assert.equal(state.mode, "ai", "a provider failure must never silently replace live AI with a script");
  assert.match(state.aiError!, /allowance was reached/);
  assert.equal(state.fields.details, "", "a failed answer is not pretended to be understood");
  assert.ok(state.aiError);
  assert.equal(speech.listening(), false, "wait for an explicit choice after AI fails");
  engine.useGuided();
  assert.equal(engine.getState().mode, "script");
  assert.ok(last(engine).includes("size or color"), "the set questions continue from the first unanswered field");
  speech.say("small and grey");
  speech.say("skip");
  assert.ok(engine.getState().finished);
  assert.equal(engine.getState().draft!.description, "I’m looking for a chair. Small and grey");
});

test("guided greetings, clarification and hesitation do not become request fields", () => {
  const speech = fakeSpeech();
  const engine = createTalkEngine({ user: { name: "Maya", area: "Harlem" }, aiAvailable: false, speech });
  engine.start({ microphone: false });
  for (const text of ["Hello", "How are you", "What do you mean", "I don't know", "Can I ask a question"]) {
    engine.sendText(text);
    assert.equal(engine.getState().fields.item, "", text);
    assert.equal(engine.getState().finished, false);
  }
  engine.sendText("a chair");
  const before = engine.getState().fields;
  engine.sendText("why do you need that");
  assert.deepEqual(engine.getState().fields, before);
  assert.match(last(engine), /size or color/);
  engine.sendText("small and wooden");
  assert.equal(engine.getState().fields.details, "small and wooden");
});

test("spoken stop pauses either brain without advancing or spending an AI call", () => {
  for (const aiAvailable of [false, true]) {
    const speech = fakeSpeech();
    let calls = 0;
    const engine = createTalkEngine({ user: { name: "Maya", area: "Harlem" }, aiAvailable, speech,
      sendTurn: async () => { calls++; throw new Error("must not call"); } });
    engine.start();
    speech.say("wait a second");
    assert.equal(engine.getState().micPaused, true);
    assert.equal(speech.listening(), false);
    assert.equal(engine.getState().fields.item, "");
    assert.equal(calls, 0);
    assert.equal(engine.getState().finished, false);
  }
});

test("a failed AI answer can be retried with its original context and no duplicate user caption", async () => {
  const sent: ConversationTurnPayload[] = [];
  const fields = { ...answers, item: "", details: "" };
  const engine = createTalkEngine({ user: { name: "Maya", area: "Maplewood" }, aiAvailable: true, speech: fakeSpeech(),
    sendTurn: async (payload) => {
      sent.push(payload);
      if (sent.length === 1) return { available: true, turn: null, message: "Temporary issue" };
      return { available: true, turn: { fields: { ...fields, item: "a desk" }, ready: false, question: "What size would fit?" }, message: "" };
    } });
  engine.start({ microphone: false });
  engine.sendText("a desk");
  await tick();
  assert.equal(engine.getState().mode, "ai");
  assert.ok(engine.getState().canRetryAi);
  engine.retryAi();
  await tick();
  assert.deepEqual(sent[1], sent[0]);
  assert.equal(engine.getState().captions.filter(c => c.speaker === "you").length, 1);
  assert.equal(engine.getState().fields.item, "a desk");
  assert.equal(engine.getState().aiError, null);
  assert.equal(engine.getState().micPaused, true);
});

test("AI clarification keeps a full request open and receives the person's actual question", async () => {
  const sent: ConversationTurnPayload[] = [];
  const engine = createTalkEngine({ user: { name: "Maya", area: "Maplewood" }, aiAvailable: true, speech: fakeSpeech(),
    sendTurn: async (payload) => {
      sent.push(payload);
      return { available: true, turn: { fields: answers, ready: false, question: "Pickup means how you would collect it. You don’t need to set a date yet." }, message: "" };
    } });
  engine.start({ microphone: false });
  engine.sendText("What does pickup mean?");
  await tick();
  assert.equal(sent[0].answer, "What does pickup mean?");
  assert.equal(engine.getState().finished, false);
  assert.match(last(engine), /Pickup means/);
});

test("daily quota pauses live AI without offering a retry that would spend another attempt", async () => {
  const engine = createTalkEngine({ user: { name: "Maya", area: "Harlem" }, aiAvailable: true, speech: fakeSpeech(),
    sendTurn: async () => { throw new ApiError("Daily allowance reached", 429); } });
  engine.start({ microphone: false });
  engine.sendText("a desk");
  await tick();
  assert.equal(engine.getState().canRetryAi, false);
  assert.equal(engine.getState().mode, "ai");
  assert.equal(engine.getState().fields.item, "");
});

test("speaking after an AI failure preserves the unanswered message as context", async () => {
  const speech = fakeSpeech();
  const sent: ConversationTurnPayload[] = [];
  const engine = createTalkEngine({ user: { name: "Maya", area: "Harlem" }, aiAvailable: true, speech,
    sendTurn: async (payload) => {
      sent.push(payload);
      if (sent.length === 1) throw new Error("Temporary issue");
      return { available: true, turn: { fields: { ...answers, area: "Harlem" }, ready: false, question: "What size?" }, message: "" };
    } });
  engine.start();
  speech.say("a desk");
  await tick();
  engine.interrupt();
  speech.say("Actually a chair instead");
  await tick();
  assert.equal(sent[1].history[0].a, "a desk");
  assert.equal(sent[1].answer, "Actually a chair instead");
});

test("the turn limit pauses without forcing a complete but unresolved draft into review", async () => {
  let calls = 0;
  const engine = createTalkEngine({ user: { name: "Maya", area: "Maplewood" }, aiAvailable: true, speech: fakeSpeech(),
    sendTurn: async () => { calls++; return { available: true, turn: { fields: answers, ready: false, question: "What would you like to change?" }, message: "" }; } });
  engine.start({ microphone: false });
  for (let i = 0; i < 9; i++) {
    engine.sendText("I'm still deciding");
    await tick();
  }
  assert.equal(calls, 8);
  assert.equal(engine.getState().finished, false);
  assert.equal(engine.getState().draft, null);
  assert.equal(engine.getState().canRetryAi, false);
  assert.match(engine.getState().aiError!, /turn limit/);
});

test("a complete AI draft stays conversational, applies corrections and opens review only by choice", async () => {
  const sent: ConversationTurnPayload[] = [];
  const engine = createTalkEngine({ user: { name: "Maya", area: "Maplewood" }, aiAvailable: true, speech: fakeSpeech(),
    sendTurn: async (payload) => {
      sent.push(payload);
      return { available: true, turn: { fields: { ...answers, details: sent.length === 1 ? "Small and grey" : "Large and grey" }, ready: true, question: "Check your draft before publishing." }, message: "" };
    } });
  engine.start({ microphone: false });
  engine.sendText("a desk, small and grey");
  await tick();
  assert.equal(engine.getState().finished, false, "ready does not end the chat");
  assert.ok(engine.getState().draft);
  engine.sendText("Make it large instead");
  await tick();
  assert.equal(sent.length, 2, "the correction must reach AI instead of just opening review");
  assert.equal(sent[1].fields.details, "Small and grey");
  assert.equal(engine.getState().draft!.requestAnswers!.details, "Large and grey");
  assert.equal(engine.getState().finished, false);
  engine.end();
  assert.equal(engine.getState().finished, true);
  const reviewed = { ...engine.getState().fields, pickup: "Sunday afternoon" };
  engine.resume(reviewed);
  assert.equal(engine.getState().finished, false);
  assert.equal(engine.getState().fields.pickup, "Sunday afternoon");
  assert.equal(engine.getState().micPaused, true, "returning from review cannot reopen the microphone");
  engine.sendText("Change it to a chair");
  await tick();
  assert.equal(sent[2].fields.pickup, "Sunday afternoon");
  assert.equal(sent[2].history.length, 2, "review must not reset the conversation");
});

test("ending early keeps a partial draft, and a stopped conversation ignores late callbacks", async () => {
  const speech = fakeSpeech();
  let release: (value: ConversationTurnResult) => void = () => {};
  const engine = createTalkEngine({
    user: { name: "Maya", area: "Harlem" },
    aiAvailable: true,
    speech,
    sendTurn: () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  });
  engine.start();
  speech.say("a bike");
  engine.end();
  release({ available: true, turn: { question: "Late question?", ready: false, fields: { item: "a car", details: "", area: "Harlem", pickup: "", name: "Maya" } }, message: "" });
  await tick();
  const state = engine.getState();
  assert.ok(state.finished);
  assert.equal(state.fields.item, "", "the late AI answer is ignored");
  assert.equal(state.draftError, "Tell us which item you need.");
  assert.equal(state.draft!.requestEntryMode, "typed");
  assert.ok(!state.captions.some((c) => c.text === "Late question?"));
});
