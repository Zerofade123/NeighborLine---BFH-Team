/*
  Talk to Ayllo: the conversation engine. A hands-free voice conversation.
  Ayllo speaks a question, the microphone opens on its own, and the answer is sent when the person
  stops talking. With live AI and a signed-in person, the server model leads the conversation;
  otherwise the set questions do. Nothing is published from here: the conversation always ends
  on a draft the person reviews.

  Framework-free port of frontend/request-flow.js. The page only draws `getState()` and calls the actions;
  lib/client/talk/useTalk.ts wraps this for React.
*/
import { requestConversationTurn, isRefusal } from "../enrichment.ts";
import type { ConversationTurnPayload, ConversationTurnResult } from "../types.ts";
import { buildDraft, keepDraft, type RequestDraft } from "./draft.ts";
import { acknowledgements, changeOfMind, cleanItem, CLOSING, emptyAnswers, nextIndex, OPENING, questions, skipWords, type TalkAnswers } from "./script.ts";
import { createBrowserSpeech, type ListenError, type ListenHandle, type SpeakHandle, type SpeechPort } from "./speech.ts";

/** What the orb shows. */
export type TalkPhase = "idle" | "listening" | "thinking" | "speaking" | "error";
/** Who leads: the server model ("ai") or the set questions ("script"). */
export type TalkMode = "ai" | "script";

export interface TalkCaption {
  id: number;
  speaker: "ayllo" | "you" | "note";
  text: string;
  /** True while the person is still speaking and the words may change. */
  pending?: boolean;
  /** True when Ayllo is refusing a banned item. */
  refusal?: boolean;
}

export interface TalkState {
  /** False until start() is called. */
  started: boolean;
  /** True when the conversation is over and `draft` is ready for the summary screen. */
  finished: boolean;
  phase: TalkPhase;
  mode: TalkMode;
  captions: TalkCaption[];
  /** The request card: what Ayllo has understood so far. */
  fields: TalkAnswers;
  /** A problem to show next to the orb (microphone blocked, nothing heard…). Cleared on the next action. */
  error: string | null;
  /** One line that says what is happening and what the person can do. Always set. */
  status: string;
  /** Accessible name of the orb button for the current phase. */
  orbLabel: string;
  /** False when the browser has no speech recognition (Firefox): open in typing mode. */
  voiceSupported: boolean;
  /** True when the microphone cannot be used: the person types instead. */
  micBlocked: boolean;
  /** True once the server refused a banned item in this conversation. */
  refused: boolean;
  /** The request to review. Set when `finished` is true; partial when the person ended early. */
  draft: RequestDraft | null;
  /** Why the draft is incomplete, when the person ended early. */
  draftError: string | null;
}

export interface TalkUser {
  name: string;
  area: string;
}

export interface TalkOptions {
  /** The signed-in person, or null. Live AI needs a signed-in person. */
  user: TalkUser | null;
  /** True when the server has an AI provider (session.aiAvailable). */
  aiAvailable: boolean;
  /** Replace browser speech, for tests. */
  speech?: SpeechPort;
  /** Replace the AI call, for tests. Defaults to requestConversationTurn. */
  sendTurn?: (payload: ConversationTurnPayload) => Promise<ConversationTurnResult>;
  /** Values carried from an earlier draft (never its photos or wording). */
  base?: Record<string, unknown>;
}

export interface StartOptions {
  /** Neighborhood to search in. Defaults to the person's My area. */
  area?: string;
  /** First name to show neighbors. Defaults to the person's name. */
  name?: string;
  /** Force the set questions even when live AI is available. */
  mode?: TalkMode;
}

export interface TalkEngine {
  getState(): TalkState;
  subscribe(listener: () => void): () => void;
  /** Begin a fresh conversation. Call it from a tap: browsers need one to open the microphone and to speak. */
  start(options?: StartOptions): void;
  /** Send a typed answer. Ignored while Ayllo is thinking. */
  sendText(text: string): void;
  /** The orb was tapped: skip Ayllo's speech, stop listening and send, or open the microphone. */
  interrupt(): void;
  /** Stop the microphone and the voice without ending the conversation (tab hidden, page covered). */
  pause(): void;
  /** End now. Keeps what was understood as a draft (complete or partial) and sets `finished`. */
  end(): void;
  /** Stop the microphone, the voice and every pending callback. Call on unmount. */
  dispose(): void;
}

const MAX_AI_TURNS = 7;

const statusFor = (phase: TalkPhase, micBlocked: boolean): string =>
  ({
    listening: "Listening… tap when you’re done",
    speaking: "Ayllo is speaking · tap to skip",
    thinking: "Ayllo is thinking…",
    idle: micBlocked ? "Type your answer below" : "Tap the microphone to answer",
    error: micBlocked ? "Type your answer below" : "Tap the microphone to try again",
  })[phase];

const orbLabelFor = (phase: TalkPhase, micBlocked: boolean): string =>
  ({
    listening: "Stop listening and send",
    speaking: "Skip and answer now",
    thinking: "Please wait",
    idle: micBlocked ? "Microphone unavailable. Type your answer" : "Start talking",
    error: micBlocked ? "Microphone unavailable. Type your answer" : "Try the microphone again",
  })[phase];

const listenFailures: Record<Exclude<ListenError, "aborted">, { message: string; blocks: boolean }> = {
  "not-allowed": { message: "The microphone is blocked. Allow it in your browser’s address bar, or type below.", blocks: true },
  "service-not-allowed": { message: "The microphone is blocked. Allow it in your browser’s address bar, or type below.", blocks: true },
  "no-speech": { message: "I didn’t hear anything. Tap the microphone and try again.", blocks: false },
  "audio-capture": { message: "No microphone was found. You can type your answer below.", blocks: true },
  network: { message: "The browser’s speech service is unavailable. You can type your answer below.", blocks: true },
  other: { message: "Listening stopped. Tap the microphone to try again.", blocks: false },
};

export function createTalkEngine(options: TalkOptions): TalkEngine {
  const speech = options.speech ?? createBrowserSpeech();
  const sendTurn = options.sendTurn ?? requestConversationTurn;
  const base = options.base ?? {};
  const listeners = new Set<() => void>();

  // Conversation state. `generation` changes on every cleanup, so late callbacks from a stopped chat do nothing.
  let answers: TalkAnswers = { ...emptyAnswers };
  let index = 0;
  let turns = 0;
  let lastQuestion = "";
  let history: { q: string; a: string }[] = [];
  let generation = 0;
  let captionId = 0;
  let listening: ListenHandle | null = null;
  let speaking: SpeakHandle | null = null;
  let pendingCaption: number | null = null;

  const voiceSupported = speech.canListen();
  let state: TalkState = {
    started: false,
    finished: false,
    phase: "idle",
    mode: options.user && options.aiAvailable ? "ai" : "script",
    captions: [],
    fields: { ...answers },
    error: null,
    status: voiceSupported ? "Tap the microphone to start" : "Voice isn’t available in this browser. Type your answers below.",
    orbLabel: voiceSupported ? "Start talking" : "Microphone unavailable. Type your answer",
    voiceSupported,
    micBlocked: !voiceSupported,
    refused: false,
    draft: null,
    draftError: null,
  };

  function set(patch: Partial<TalkState>): void {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  }

  function setPhase(phase: TalkPhase, message?: string): void {
    const micBlocked = state.micBlocked;
    set({
      phase,
      error: phase === "error" ? (message ?? "Something went wrong.") : null,
      status: phase === "error" ? statusFor(phase, micBlocked) : (message ?? statusFor(phase, micBlocked)),
      orbLabel: orbLabelFor(phase, micBlocked),
    });
  }

  function caption(speaker: TalkCaption["speaker"], text: string, extra: Partial<TalkCaption> = {}): number {
    const id = ++captionId;
    set({ captions: [...state.captions, { id, speaker, text, ...extra }] });
    return id;
  }

  function syncFields(): void {
    set({ fields: { ...answers } });
  }

  function stopVoice(): void {
    const handle = listening;
    listening = null;
    handle?.abort();
    const voice = speaking;
    speaking = null;
    voice?.stop();
    if (pendingCaption !== null) {
      const id = pendingCaption;
      pendingCaption = null;
      set({ captions: state.captions.filter((entry) => entry.id !== id) });
    }
  }

  function cleanup(): void {
    generation++;
    stopVoice();
  }

  // ---- Chat building blocks ----
  function ask(text: string, extra: Partial<TalkCaption> = {}): void {
    lastQuestion = text;
    caption("ayllo", text, extra);
    speak(text, listen);
  }

  function speak(text: string, then: () => void): void {
    const current = generation;
    const done = () => {
      if (current !== generation) return;
      speaking = null;
      then();
    };
    if (!speech.canSpeak()) {
      done();
      return;
    }
    setPhase("speaking");
    speaking = speech.speak(text, done);
  }

  function listen(): void {
    if (!state.started || state.finished) return;
    if (state.micBlocked) {
      setPhase("idle");
      return;
    }
    const current = generation;
    const handle = speech.listen({
      onInterim(text) {
        if (current !== generation) return;
        if (pendingCaption === null) pendingCaption = caption("you", text, { pending: true });
        else {
          const id = pendingCaption;
          set({ captions: state.captions.map((entry) => (entry.id === id ? { ...entry, text } : entry)) });
        }
      },
      onEnd({ heard, error }) {
        if (current !== generation) return;
        listening = null;
        const id = pendingCaption;
        pendingCaption = null;
        if (heard) {
          const text = heard.slice(0, 1000);
          if (id === null) caption("you", text);
          else set({ captions: state.captions.map((entry) => (entry.id === id ? { ...entry, text, pending: false } : entry)) });
          answer(text);
          return;
        }
        if (id !== null) set({ captions: state.captions.filter((entry) => entry.id !== id) });
        const failure = error && error !== "aborted" ? listenFailures[error] : null;
        if (failure?.blocks) set({ micBlocked: true });
        if (failure) setPhase("error", failure.message);
        else setPhase("idle");
      },
    });
    if (handle === "unsupported") {
      set({ micBlocked: true });
      setPhase("idle");
      return;
    }
    if (handle === "failed") {
      setPhase("error", "The microphone could not start. Tap to try again, or type below.");
      return;
    }
    listening = handle;
    setPhase("listening");
  }

  // ---- The two brains ----
  function answer(text: string): void {
    if (state.mode === "ai") void aiTurn(text);
    else scriptTurn(text);
  }

  function scriptTurn(text: string): void {
    const question = questions[index];
    if (!question) {
      finish();
      return;
    }
    const change = question.key !== "item" && text.trim().match(changeOfMind);
    if (change && cleanItem(change[1])) {
      answers.item = cleanItem(change[1]).replace(/\s+instead$/i, "").slice(0, 90);
      answers.details = "";
      syncFields();
      index = nextIndex(answers, 1);
      if (index >= questions.length) {
        finish();
        return;
      }
      ask("Got it, " + answers.item + " instead. " + questions[index].question);
      return;
    }
    const skip = skipWords.test(text.trim());
    if (question.required && skip) {
      ask("I need this one to find a match. " + question.question);
      return;
    }
    answers[question.key] = skip ? "" : (question.key === "item" ? cleanItem(text) : text).slice(0, question.max);
    syncFields();
    index = nextIndex(answers, index + 1);
    if (index >= questions.length) {
      finish();
      return;
    }
    ask(acknowledgements[index % 3] + questions[index].question);
  }

  async function aiTurn(text: string): Promise<void> {
    if (turns > MAX_AI_TURNS) {
      finish();
      return;
    }
    const current = generation;
    setPhase("thinking");
    try {
      const fields: TalkAnswers = { ...emptyAnswers };
      for (const question of questions) fields[question.key] = String(answers[question.key] || "");
      const data = await sendTurn({ answer: text, question: lastQuestion, fields, turn: turns, history: history.slice(-14) });
      if (current !== generation) return;
      if (!data.turn) {
        toScript(data.message);
        return;
      }
      // The model sees the whole conversation, so it can tell when the person changes their mind.
      history.push({ q: lastQuestion.slice(0, 350), a: text.slice(0, 1000) });
      answers = { ...answers, ...data.turn.fields };
      turns++;
      syncFields();
      const refusal = isRefusal(data);
      if (refusal) set({ refused: true });
      if (data.turn.ready) {
        finish();
        return;
      }
      ask(data.turn.question, refusal ? { refusal: true } : {});
    } catch (error) {
      if (current === generation) toScript(error instanceof Error ? error.message : "");
    }
  }

  function toScript(reason?: string): void {
    set({ mode: "script" });
    caption("note", "Live AI couldn’t answer" + (reason ? ": " + reason : ".") + " I’ll continue with a few set questions.");
    index = nextIndex(answers, 0);
    if (index >= questions.length) {
      finish();
      return;
    }
    ask(questions[index].question);
  }

  function finish(): void {
    const result = buildDraft(answers, base);
    if (result.error) {
      set({ mode: "script" });
      index = nextIndex(answers, 0);
      if (index < questions.length) {
        ask("Almost done. " + questions[index].question);
        return;
      }
    }
    if (!result.draft) {
      setPhase("error", result.error);
      return;
    }
    const draft = result.draft;
    set({ draft, draftError: null });
    caption("ayllo", CLOSING);
    speak(CLOSING, () => {
      set({ finished: true });
      setPhase("idle", "Your request is ready to review");
    });
  }

  return {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    start(startOptions = {}) {
      // A conversation always starts fresh; only the neighborhood and the first name carry over.
      cleanup();
      answers = { ...emptyAnswers, area: (startOptions.area ?? options.user?.area ?? "").trim(), name: (startOptions.name ?? options.user?.name ?? "").trim() };
      index = 0;
      turns = 0;
      history = [];
      lastQuestion = "";
      const mode: TalkMode = startOptions.mode ?? (options.user && options.aiAvailable ? "ai" : "script");
      set({
        started: true,
        finished: false,
        mode,
        captions: [],
        fields: { ...answers },
        error: null,
        micBlocked: !speech.canListen(),
        refused: false,
        draft: null,
        draftError: null,
      });
      const hello = answers.name ? "Hi " + answers.name + "! " : "Hi! ";
      if (mode === "ai") {
        ask(hello + OPENING);
        return;
      }
      index = nextIndex(answers, 0);
      if (index >= questions.length) {
        finish();
        return;
      }
      ask(hello + questions[index].question);
    },

    sendText(text) {
      const value = String(text ?? "").trim().slice(0, 1000);
      if (!value || !state.started || state.finished || state.phase === "thinking") return;
      if (state.draft) {
        // The closing line is being spoken: go straight to the summary.
        cleanup();
        set({ finished: true });
        setPhase("idle", "Your request is ready to review");
        return;
      }
      // Typing interrupts the voice, but the conversation carries on.
      stopVoice();
      generation++;
      caption("you", value);
      answer(value);
    },

    interrupt() {
      if (!state.started || state.finished) return;
      if (state.phase === "speaking") {
        speaking?.skip(); // the speech callback then opens the microphone
        return;
      }
      if (state.phase === "listening") {
        listening?.stop();
        return;
      }
      if (state.phase === "thinking" || state.micBlocked) return;
      listen();
    },

    pause() {
      if (!state.started || state.finished || state.phase === "thinking") return;
      cleanup();
      if (state.draft) set({ finished: true });
      setPhase("idle", state.draft ? "Your request is ready to review" : undefined);
    },

    end() {
      cleanup();
      const result = buildDraft(answers, base);
      set({ finished: true, draft: result.draft ?? keepDraft(answers, base), draftError: result.error ?? null });
      setPhase("idle", "Conversation ended");
    },

    dispose() {
      cleanup();
    },
  };
}
