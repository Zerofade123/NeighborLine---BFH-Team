/*
  Browser speech, behind one small interface so the conversation engine can be tested without a browser.
  Recognition turns the voice into text on the device or in the browser's speech service: Ayllo never
  receives or stores audio. Ported from frontend/request-flow.js, with the same error handling and timers.
*/
import { LANG } from "./script.ts";
import { speakNaturally, type NaturalSpeechRoot } from "./natural-speech.ts";

/** Recognition error codes of the Web Speech API that the engine reacts to. */
export type ListenError = "not-allowed" | "service-not-allowed" | "no-speech" | "audio-capture" | "network" | "aborted" | "other";

export interface ListenHandlers {
  /** Called with everything heard so far, each time the transcript grows. */
  onInterim(text: string): void;
  /** Called once when listening is over, with the final transcript ("" when nothing was heard). */
  onEnd(result: { heard: string; error: ListenError | null }): void;
}

export interface ListenHandle {
  /** Stop listening and deliver what was heard through onEnd. */
  stop(): void;
  /** Stop listening and deliver nothing. */
  abort(): void;
}

export interface SpeakHandle {
  /** Stop talking now and continue as if the sentence had finished. */
  skip(): void;
  /** Stop talking and never call onDone. */
  stop(): void;
}

export interface SpeechPort {
  canListen(): boolean;
  canSpeak(): boolean;
  /** Say `text`, then call `onDone` exactly once: when it ends, fails, is skipped, or after a safety timeout. */
  speak(text: string, onDone: () => void): SpeakHandle;
  /** Open the microphone. Returns "unsupported" when recognition cannot be created, "failed" when it cannot start. */
  listen(handlers: ListenHandlers): ListenHandle | "unsupported" | "failed";
}

/** Stop listening on our own after 30 seconds. */
export const LISTEN_TIMEOUT = 30_000;
/** Some browsers never fire `onend`: never leave the person waiting. */
export const speechTimeout = (text: string) => Math.max(4000, text.length * 95);

/*
  SpeechRecognition is not in TypeScript's DOM types and is prefixed in some browsers, so the
  browser objects are read as untyped values here, and only here. Everything else uses SpeechPort.
*/
/* eslint-disable @typescript-eslint/no-explicit-any */
type Root = Record<string, any>;

/** The real implementation, over SpeechRecognition and speechSynthesis. */
export function createBrowserSpeech(root: Root = globalThis as Root, options: { naturalVoice?: boolean } = {}): SpeechPort {
  const Recognition = () => root.SpeechRecognition || root.webkitSpeechRecognition;
  const canSpeak = () => !!(root.speechSynthesis && root.SpeechSynthesisUtterance);

  const browser: SpeechPort = {
    canListen: () => !!Recognition(),
    canSpeak,

    speak(text, onDone) {
      let done = false;
      // Declared before `finish`/`release`, which may run before the timer exists.
      // eslint-disable-next-line prefer-const
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        onDone();
      };
      const silence = () => {
        try {
          root.speechSynthesis?.cancel();
        } catch {
          /* nothing to cancel */
        }
      };
      if (!canSpeak()) {
        finish();
        return { skip() {}, stop() {} };
      }
      silence();
      const utterance = new root.SpeechSynthesisUtterance(text);
      utterance.lang = LANG;
      utterance.rate = 1.02;
      const voices: any[] = (root.speechSynthesis.getVoices() || []).filter((voice: any) => voice.lang?.startsWith("en"));
      utterance.voice = voices.find((voice) => /natural|google us|samantha|aria|jenny/i.test(voice.name)) || voices.find((voice) => voice.lang === LANG) || null;
      utterance.onend = finish;
      utterance.onerror = finish;
      timer = setTimeout(finish, speechTimeout(text));
      try {
        root.speechSynthesis.speak(utterance);
      } catch {
        finish();
      }
      return {
        skip() {
          silence();
          finish();
        },
        stop() {
          done = true;
          clearTimeout(timer);
          utterance.onend = utterance.onerror = null;
          silence();
        },
      };
    },

    listen(handlers) {
      const Constructor = Recognition();
      if (!Constructor) return "unsupported";
      let current: any;
      try {
        current = new Constructor();
      } catch {
        return "unsupported";
      }
      let heard = "";
      let error: ListenError | null = null;
      let over = false;
      // Declared before `finish`/`release`, which may run before the timer exists.
      // eslint-disable-next-line prefer-const
      let timer: ReturnType<typeof setTimeout> | undefined;
      const release = () => {
        over = true;
        clearTimeout(timer);
        current.onresult = current.onerror = current.onend = null;
      };
      current.lang = LANG;
      current.continuous = false;
      current.interimResults = true;
      current.maxAlternatives = 1;
      current.onresult = (event: any) => {
        if (over) return;
        heard = Array.from(event.results as ArrayLike<any>).map((result) => result[0].transcript).join("").trim();
        if (heard) handlers.onInterim(heard);
      };
      current.onerror = (event: any) => {
        if (over) return;
        const code = String(event?.error || "other");
        error = (["not-allowed", "service-not-allowed", "no-speech", "audio-capture", "network", "aborted"].includes(code) ? code : "other") as ListenError;
      };
      current.onend = () => {
        if (over) return;
        release();
        handlers.onEnd({ heard, error });
      };
      try {
        current.start();
      } catch {
        release();
        return "failed";
      }
      timer = setTimeout(() => {
        try {
          current.stop();
        } catch {
          /* already stopped */
        }
      }, LISTEN_TIMEOUT);
      return {
        stop() {
          try {
            current.stop();
          } catch {
            /* already stopped */
          }
        },
        abort() {
          if (over) return;
          release();
          try {
            current.abort();
          } catch {
            /* already stopped */
          }
        },
      };
    },
  };
  if (!options.naturalVoice) return browser;
  return {
    ...browser,
    canSpeak: () => !!root.Audio || browser.canSpeak(),
    speak(text, done) {
      if (!root.Audio || !root.fetch || text.length > 350) return browser.speak(text, done);
      return speakNaturally(root as unknown as NaturalSpeechRoot, text, done, finished => browser.speak(text, finished));
    },
  };
}
