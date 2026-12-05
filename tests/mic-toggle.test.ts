import { test } from "node:test";
import assert from "node:assert/strict";
import { createTalkEngine } from "../lib/client/talk/engine.ts";
import type { ListenHandlers, SpeechPort } from "../lib/client/talk/speech.ts";
import type { ConversationTurnResult } from "../lib/client/types.ts";

function controlledSpeech() {
  const microphones: ListenHandlers[] = [];
  const completions: (() => void)[] = [];
  let active = false;
  let current: ListenHandlers | null = null;
  const speech: SpeechPort = {
    canListen: () => true,
    canSpeak: () => true,
    speak(_text, done) {
      completions.push(done);
      return { skip: done, stop() {} };
    },
    listen(handlers) {
      active = true;
      current = handlers;
      microphones.push(handlers);
      return {
        stop() { active = false; current = null; handlers.onEnd({ heard: "a desk", error: null }); },
        abort() { active = false; current = null; },
      };
    },
  };
  return {
    speech, microphones, completions,
    active: () => active,
    finishSpeaking: () => completions.at(-1)!(),
    say(text: string) {
      const handlers = current!;
      active = false;
      current = null;
      handlers.onInterim(text);
      handlers.onEnd({ heard: text, error: null });
    },
  };
}

test("turning off during speech ignores late speech completion and typing never reopens the mic", () => {
  const audio = controlledSpeech();
  const engine = createTalkEngine({ user: { name: "Maya", area: "Harlem" }, aiAvailable: false, speech: audio.speech });
  engine.start();
  engine.interrupt();
  audio.finishSpeaking();
  assert.equal(audio.active(), false, "a late speech callback must not restart recognition");
  assert.equal(engine.getState().micPaused, true);
  assert.equal(engine.getState().orbLabel, "Turn microphone on");
  engine.sendText("a chair");
  assert.equal(audio.active(), false);
  assert.equal(audio.microphones.length, 0);
  assert.match(engine.getState().status, /Microphone off/);
  engine.interrupt();
  assert.equal(audio.active(), true, "only an explicit tap turns recognition back on");
  assert.equal(engine.getState().micPaused, false);
});

test("turning off listening discards partial audio and ignores callbacks even after resuming", () => {
  const audio = controlledSpeech();
  const engine = createTalkEngine({ user: { name: "Maya", area: "Harlem" }, aiAvailable: false, speech: audio.speech });
  engine.start();
  audio.finishSpeaking();
  const old = audio.microphones[0];
  old.onInterim("unfinished answer");
  engine.interrupt();
  assert.equal(audio.active(), false);
  old.onEnd({ heard: "a desk", error: null });
  assert.equal(engine.getState().fields.item, "", "switching off must not submit partial speech");
  assert.equal(engine.getState().captions.some((entry) => entry.pending), false);
  engine.interrupt();
  old.onInterim("stale answer");
  old.onEnd({ heard: "a lamp", error: null });
  assert.equal(engine.getState().fields.item, "");
  audio.say("a chair");
  assert.equal(engine.getState().fields.item, "a chair");
});

test("an in-flight AI reply cannot turn the microphone back on", async () => {
  const audio = controlledSpeech();
  let resolve!: (reply: ConversationTurnResult) => void;
  const engine = createTalkEngine({
    user: { name: "Maya", area: "Harlem" }, aiAvailable: true, speech: audio.speech,
    sendTurn: () => new Promise((done) => { resolve = done; }),
  });
  engine.start();
  audio.finishSpeaking();
  audio.say("a chair");
  assert.equal(engine.getState().phase, "thinking");
  engine.interrupt();
  resolve({ available: true, message: "", turn: { question: "Any size or color?", ready: false,
    fields: { item: "a chair", details: "", area: "Harlem", pickup: "", name: "Maya" } } });
  await new Promise((done) => setTimeout(done, 0));
  assert.equal(engine.getState().fields.item, "a chair", "the useful AI reply is retained");
  assert.equal(engine.getState().micPaused, true);
  assert.equal(audio.active(), false);
  assert.equal(audio.microphones.length, 1);
  assert.equal(audio.completions.length, 1, "the paused conversation must not autoplay audio");
  engine.interrupt();
  assert.equal(audio.active(), true);
});

test("hiding the page while AI is pending keeps it paused after a provider failure", async () => {
  const audio = controlledSpeech();
  let reject!: (error: Error) => void;
  const engine = createTalkEngine({
    user: { name: "Maya", area: "Harlem" }, aiAvailable: true, speech: audio.speech,
    sendTurn: () => new Promise((_done, fail) => { reject = fail; }),
  });
  engine.start();
  audio.finishSpeaking();
  audio.say("a chair");
  engine.pause();
  reject(new Error("Provider unavailable"));
  await new Promise((done) => setTimeout(done, 0));
  assert.equal(engine.getState().mode, "ai");
  assert.ok(engine.getState().aiError);
  assert.equal(engine.getState().micPaused, true);
  assert.equal(audio.active(), false);
  assert.equal(audio.completions.length, 1);
});

test("starting by typing leaves speech off and a paused conversation still reaches review", () => {
  const audio = controlledSpeech();
  const engine = createTalkEngine({ user: { name: "Maya", area: "Harlem" }, aiAvailable: false, speech: audio.speech });
  engine.start({ microphone: false });
  assert.equal(audio.completions.length, 0);
  engine.sendText("a chair");
  engine.sendText("small and grey");
  engine.sendText("weekends");
  assert.equal(engine.getState().finished, true);
  assert.equal(engine.getState().draft?.title, "Looking for a chair");
  assert.equal(audio.microphones.length, 0);
  assert.equal(audio.completions.length, 0);
});
