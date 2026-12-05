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
import { ApiError } from "../api.ts";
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
  /** The person turned voice off. Only an explicit tap may enable it again. */
  micPaused: boolean;
  /** True once the server refused a banned item in this conversation. */
  refused: boolean;
  /** A ready request while AI chat stays open, or the complete/partial request on review. */
  draft: RequestDraft | null;
  /** Why the draft is incomplete, when the person ended early. */
  draftError: string | null;
  /** Live AI stopped; the person chooses retry, guided questions, or review. */
  aiError: string | null;
  canRetryAi: boolean;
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
  /** Authenticated, enabled server speech. Browser voice remains the fallback. */
  naturalVoice?: boolean;
  /** Replace browser speech, for tests. */
  speech?: SpeechPort;
  /** Replace the AI call, for tests. Defaults to requestConversationTurn. */
  sendTurn?: (payload: ConversationTurnPayload) => Promise<ConversationTurnResult>;
  /** Values carried from an earlier draft (never its photos or wording). */
  base?: Record<string, unknown>;
}

export interface StartOptions {
  /** false when starting by typing: do not open the microphone or autoplay speech. */
  microphone?: boolean;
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
  retryAi(): void;
  useGuided(): void;
  /** Return from review without resetting the conversation or reviewed edits. */
  resume(fields?: TalkAnswers): void;
  /** Toggle voice off/on. Turning it off aborts partial audio and persists across turns. */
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
    listening: "Listening… tap to turn the microphone off",
    speaking: "Ayllo is speaking · tap to pause voice",
    thinking: "Ayllo is thinking…",
    idle: micBlocked ? "Type your answer below" : "Tap the microphone to answer",
    error: micBlocked ? "Type your answer below" : "Tap the microphone to try again",
  })[phase];

const orbLabelFor = (phase: TalkPhase, micBlocked: boolean): string =>
  ({
    listening: "Turn microphone off",
    speaking: "Turn microphone off",
    thinking: "Turn microphone off",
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
  const speech = options.speech ?? createBrowserSpeech(undefined, { naturalVoice: options.naturalVoice });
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
  let audioGeneration = 0;
  let captionId = 0;
  let listening: ListenHandle | null = null;
  let speaking: SpeakHandle | null = null;
  let pendingCaption: number | null = null;
  let pendingAnswer: string | null = null;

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
    micPaused: false,
    refused: false,
    draft: null,
    draftError: null,
    aiError: null,
    canRetryAi: false,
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
      status: state.micPaused && !micBlocked && !state.finished
        ? "Microphone off · " + (phase === "thinking" ? "Ayllo is thinking. You can turn the microphone on when you are ready." : "Tap to turn it on, or type your answer below.")
        : phase === "error" ? statusFor(phase, micBlocked) : (message ?? statusFor(phase, micBlocked)),
      orbLabel: state.micPaused && !micBlocked ? "Turn microphone on" : orbLabelFor(phase, micBlocked),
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
    audioGeneration++;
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
    const audio = audioGeneration;
    const done = () => {
      if (current !== generation || audio !== audioGeneration) return;
      speaking = null;
      then();
    };
    if (state.micPaused || !speech.canSpeak()) {
      done();
      return;
    }
    setPhase("speaking");
    speaking = speech.speak(text, done);
  }

  function listen(): void {
    if (!state.started || state.finished) return;
    if (state.micBlocked || state.micPaused) {
      setPhase("idle");
      return;
    }
    const current = generation;
    const audio = audioGeneration;
    let ended = false;
    const handle = speech.listen({
      onInterim(text) {
        if (ended || current !== generation || audio !== audioGeneration || state.micPaused) return;
        if (pendingCaption === null) pendingCaption = caption("you", text, { pending: true });
        else {
          const id = pendingCaption;
          set({ captions: state.captions.map((entry) => (entry.id === id ? { ...entry, text } : entry)) });
        }
      },
      onEnd({ heard, error }) {
        if (ended || current !== generation || audio !== audioGeneration || state.micPaused) return;
        ended = true;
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
      ended = true;
      set({ micBlocked: true });
      setPhase("idle");
      return;
    }
    if (handle === "failed") {
      ended = true;
      setPhase("error", "The microphone could not start. Tap to try again, or type below.");
      return;
    }
    listening = handle;
    setPhase("listening");
  }

  function pauseVoice(): void {
    set({ micPaused: true });
    if (state.phase === "thinking") {
      // Keep the useful AI response, but retire all audio callbacks and never reopen voice.
      stopVoice();
      setPhase("thinking");
      return;
    }
    cleanup();
    if (state.draft && state.mode === "script") set({ finished: true });
    setPhase("idle", state.draft ? "Your request is ready to review" : undefined);
  }

  // ---- The two brains ----
  function answer(text: string): void {
    // A spoken pause is a control, never a value for the next request field.
    if (/^(?:(?:okay|ok|please)[, ]+)?(?:stop(?: talking| listening)?|pause|wait(?: a (?:second|minute|moment))?|hold on|not now|cancel(?: that)?|never mind)[.!]*$/i.test(text.trim())) {
      pauseVoice();
      caption("note", "Paused. Nothing changed. Turn the microphone on or type whenever you’re ready.");
      return;
    }
    if (state.mode === "ai") {
      // Preserve an unanswered turn as context when the person changes what
      // they say. Retrying bypasses this path and sends the original once.
      if (pendingAnswer !== null) {
        history.push({ q: lastQuestion.slice(0, 350), a: pendingAnswer });
        pendingAnswer = null;
      }
      void aiTurn(text);
    }
    else scriptTurn(text);
  }

  function scriptTurn(text: string): void {
    const question = questions[index];
    if (!question) {
      finish();
      return;
    }
    // Guided mode cannot interpret open conversation. Never save an obvious
    // greeting, question or hesitation as an item, size, place or first name.
    const value = text.trim();
    if (/^(?:hi|hello|hey|how are you|thanks|thank you|i (?:don[’']t know|am not sure)|i[’']m not sure|not sure|maybe|that[’']s wrong|that is wrong|something else|actually)[.!?]*$/i.test(value)
      || /\?$/.test(value) || /^(?:what|who|why|how|where|when|can (?:you|i)|could (?:you|i)|do you|are you|tell me|explain)\b/i.test(value)
      || /\b(?:what do you mean|i (?:don[’']t|do not) understand)\b/i.test(value)) {
      ask("I’m using guided questions, so I can’t interpret that reliably. Nothing changed. " + question.question);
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
      pendingAnswer = text;
      aiFailed("This conversation has reached its turn limit. Review what we have, or choose guided questions to add more.", false);
      return;
    }
    const current = generation;
    pendingAnswer = text;
    set({ aiError: null, canRetryAi: false, draft: null });
    setPhase("thinking");
    try {
      const fields: TalkAnswers = { ...emptyAnswers };
      for (const question of questions) fields[question.key] = String(answers[question.key] || "");
      const data = await sendTurn({ answer: text, question: lastQuestion, fields, turn: turns, history: history.slice(-14) });
      if (current !== generation) return;
      if (!data.turn) {
        aiFailed(data.message || "Ayllo couldn’t reply right now. Your answer is still in the conversation.");
        return;
      }
      // The model sees the whole conversation, so it can tell when the person changes their mind.
      history.push({ q: lastQuestion.slice(0, 350), a: text.slice(0, 1000) });
      pendingAnswer = null;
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
      if (current === generation) aiFailed(error instanceof Error ? error.message : "Ayllo couldn’t reply right now.", !(error instanceof ApiError && [401, 429].includes(error.status)));
    }
  }

  function aiFailed(reason: string, retryable = true): void {
    stopVoice();
    set({ aiError: reason, canRetryAi: retryable });
    setPhase("idle", "Live AI paused · choose how to continue below");
    caption("note", reason + " Nothing was added to your request. Choose how to continue below.");
  }

  function useGuided(): void {
    if (!state.started || state.finished || state.phase === "thinking") return;
    cleanup();
    pendingAnswer = null;
    set({ mode: "script", aiError: null, canRetryAi: false });
    caption("note", "You chose guided questions. These are fixed questions, not live AI. Any unanswered message stays in the conversation; only the answers you give next will be added.");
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
      index = nextIndex(answers, 0);
      if (index < questions.length) {
        if (state.mode === "ai") aiFailed("Ayllo’s reply was missing required information. Use guided questions, or review and edit it.", false);
        else ask("Almost done. " + questions[index].question);
        return;
      }
    }
    if (!result.draft) {
      setPhase("error", result.error);
      return;
    }
    const draft = result.draft;
    set({ draft, draftError: null });
    if (state.mode === "ai") lastQuestion = CLOSING;
    caption("ayllo", CLOSING);
    speak(CLOSING, () => {
      if (state.mode === "ai") {
        // A complete draft is an invitation to review, not the end of the chat.
        listen();
      } else {
        set({ finished: true });
        setPhase("idle", "Your request is ready to review");
      }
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
      pendingAnswer = null;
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
        micPaused: startOptions.microphone === false,
        refused: false,
        draft: null,
        draftError: null,
        aiError: null,
        canRetryAi: false,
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
      if (state.draft && state.mode === "script") {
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

    retryAi() {
      if (!state.canRetryAi || state.phase === "thinking" || state.finished || pendingAnswer === null) return;
      void aiTurn(pendingAnswer);
    },

    useGuided,

    resume(fields) {
      if (!state.started || !state.finished || state.mode !== "ai") return;
      cleanup();
      if (fields) {
        for (const question of questions) answers[question.key] = String(fields[question.key] ?? "").trim().slice(0, question.max);
      }
      set({ finished: false, draft: null, draftError: null, aiError: null, canRetryAi: false, micPaused: true });
      syncFields();
      ask("Your draft is still here. What would you like to change?");
    },

    interrupt() {
      if (!state.started || state.finished || state.micBlocked) return;
      if (!state.micPaused && ["speaking", "listening", "thinking"].includes(state.phase)) {
        pauseVoice();
        return;
      }
      set({ micPaused: false });
      if (state.phase === "thinking") {
        setPhase("thinking");
        return;
      }
      listen();
    },

    pause() {
      if (!state.started || state.finished) return;
      pauseVoice();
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
