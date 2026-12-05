import { test } from "node:test";
import assert from "node:assert/strict";
import { renderSpeech, speechReady, speechResponse } from "../lib/speech.ts";
import { speakNaturally, type AudioPlayer, type NaturalSpeechRoot } from "../lib/client/talk/natural-speech.ts";
import type { Db } from "../lib/platform/db.ts";
import { guideRequest } from "../lib/community/enrichment.ts";

const env = { OPENAI_API_KEY: "unit-test-not-real", AYLLO_SPEECH_ENABLED: "true" };
const text = "Hi, I'm Ayllo. What would you like a neighbor to help you find?";
const audioReply = (transcript = text) => Response.json({ choices: [{ finish_reason: "stop", message: { audio: { data: btoa("ID3-unit-test-audio"), transcript } } }] });
const tick = () => new Promise(done => setTimeout(done, 0));

test("natural speech is explicit, uses server credentials and reads the supplied words only", async () => {
  assert.equal(speechReady({ OPENAI_API_KEY: env.OPENAI_API_KEY }), false);
  assert.equal(speechReady({ ...env, AI_ENABLED: "false" }), false);
  let calls = 0;
  const fetcher: typeof fetch = async (url, init) => {
    calls++;
    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    assert.equal(init?.redirect, "manual");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.store, false);
    assert.equal(body.model, "gpt-audio-1.5");
    assert.equal(body.audio.voice, "marin");
    assert.deepEqual(JSON.parse(body.messages[1].content), { textToRead: text });
    return audioReply();
  };
  assert.equal(await renderSpeech({ ...env, AYLLO_SPEECH_ENABLED: "false" }, text, fetcher), null);
  assert.equal(calls, 0);
  assert.ok(await renderSpeech(env, text, fetcher));
  assert.equal(calls, 1);
  assert.equal(await renderSpeech(env, text, async () => audioReply("I reserved an item for you.")), null);
  assert.equal(await renderSpeech(env, "x".repeat(351), fetcher), null);
});

test("speech validates consent and claims its separate capped allowance before any provider call", async () => {
  let claims = 0, external = 0;
  const db = { prepare(sql: string) {
    assert.match(sql, /ai_usage\.count<30/);
    return { bind(id: string) { assert.match(id, /^speech:/); return { async run() { claims++; return { meta: { changes: 0 } }; } }; } };
  } } as unknown as Db;
  const fetcher: typeof fetch = async () => { external++; return audioReply(); };
  assert.equal((await speechResponse({ text }, "user", db, env, fetcher)).status, 400);
  assert.equal(claims, 0);
  assert.equal((await speechResponse({ text, consent: true }, "user", db, env, fetcher)).status, 429);
  assert.equal(external, 0);
});

function playerRoot(fetcher: typeof fetch) {
  const players: AudioPlayer[] = [];
  let revoked = 0;
  class Player implements AudioPlayer {
    src: string;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(url: string) { this.src = url; players.push(this); }
    async play() {}
    pause() {}
  }
  const root: NaturalSpeechRoot = { fetch: fetcher, Audio: Player, URL: { createObjectURL: () => "blob:unit", revokeObjectURL: () => { revoked++; } } };
  return { root, players, revoked: () => revoked };
}

test("turning voice off during generation aborts the request and ignores its late audio", async () => {
  let resolve!: (response: Response) => void;
  let requestSignal: AbortSignal | null | undefined;
  const p = playerRoot(async (_url, init) => { requestSignal = init?.signal; return new Promise(done => { resolve = done; }); });
  let finished = 0, fallbacks = 0;
  const handle = speakNaturally(p.root, text, () => { finished++; }, () => { fallbacks++; return { skip() {}, stop() {} }; });
  handle.stop();
  assert.equal(requestSignal?.aborted, true);
  resolve(new Response("ID3-audio", { headers: { "Content-Type": "audio/mpeg" } }));
  await tick();
  assert.equal(p.players.length, 0);
  assert.equal(finished, 0);
  assert.equal(fallbacks, 0);
});

test("completed playback advances once and releases its audio URL", async () => {
  const p = playerRoot(async () => new Response("ID3-audio", { headers: { "Content-Type": "audio/mpeg" } }));
  let finished = 0;
  const handle = speakNaturally(p.root, text, () => { finished++; }, () => { throw new Error("Unexpected fallback"); });
  await tick();
  assert.equal(p.players.length, 1);
  const end = p.players[0].onended!;
  end(); end(); handle.skip();
  assert.equal(finished, 1);
  assert.equal(p.revoked(), 1);
});

test("provider failure falls back once and stopping playback never advances listening", async () => {
  const p = playerRoot(async () => new Response("", { status: 503 }));
  let finished = 0, fallbackDone: (() => void) | undefined;
  const handle = speakNaturally(p.root, text, () => { finished++; }, done => { fallbackDone = done; return { skip() {}, stop() {} }; });
  await tick();
  handle.stop(); fallbackDone?.();
  assert.equal(finished, 0);
});

test("pausing generated audio ignores a late ended event and releases playback resources", async () => {
  const p = playerRoot(async () => new Response("ID3-audio", { headers: { "Content-Type": "audio/mpeg" } }));
  let finished = 0;
  const handle = speakNaturally(p.root, text, () => { finished++; }, () => { throw new Error("Unexpected fallback"); });
  await tick();
  const end = p.players[0].onended!;
  handle.stop(); end();
  assert.equal(finished, 0);
  assert.equal(p.players[0].src, "");
  assert.equal(p.revoked(), 1);
});

test("model replies cannot silently invent a profile or claim to have reserved an item", async () => {
  const fields = { item: "a chair", details: "", area: "Harlem", pickup: "", name: "Maya" };
  const turn = { answer: "a chair", question: "What do you need?", fields, turn: 0, history: [] };
  const reply = (question: string) => Response.json({ output: [{ content: [{ type: "output_text", text: JSON.stringify({ intent: "request", question, ready: false, fields: { ...fields, area: "Astoria", name: "Zoe" } }) }] }] });
  const result = await guideRequest({ OPENAI_API_KEY: env.OPENAI_API_KEY }, turn, async () => reply("Any size preference?"));
  assert.equal(result?.fields.area, "Harlem");
  assert.equal(result?.fields.name, "Maya");
  assert.equal(await guideRequest({ OPENAI_API_KEY: env.OPENAI_API_KEY }, turn, async () => reply("I've reserved a chair for you.")), null);
});
