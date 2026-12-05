"use client";
/*
  React binding for the Talk to Ayllo engine. The page only draws:

    const talk = useTalk();
    <VoiceOrb state={talk.phase} label={talk.orbLabel} onPress={talk.interrupt} />
    <CaptionFeed captions={talk.captions} />
    <RequestCard fields={talk.fields} />
    talk.start()            // from a tap
    talk.sendText(value)    // the always-visible text input
    talk.end()              // the end button
    talk.finished && talk.draft   → show the editable summary, publish with createListing(toListingPayload(draft))
*/
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { useSession } from "../hooks.ts";
import { createTalkEngine, type StartOptions, type TalkEngine, type TalkOptions, type TalkState } from "./engine.ts";
import type { TalkAnswers } from "./script.ts";

export interface UseTalk extends TalkState {
  /** True while the session is loading: wait before offering to start. */
  loading: boolean;
  /** True when live AI exists but the person is signed out: offer to sign in, or continue with set questions. */
  aiNeedsSignIn: boolean;
  /** True when the person has no neighborhood yet: ask for My area before starting, then start({ area }). */
  needsArea: boolean;
  start: (options?: StartOptions) => void;
  sendText: (text: string) => void;
  retryAi: () => void;
  useGuided: () => void;
  resume: (fields?: TalkAnswers) => void;
  interrupt: () => void;
  end: () => void;
}

const SERVER_STATE: TalkState = {
  started: false,
  finished: false,
  phase: "idle",
  mode: "script",
  captions: [],
  fields: { item: "", details: "", area: "", pickup: "", name: "" },
  error: null,
  status: "",
  orbLabel: "Start talking",
  voiceSupported: true,
  micBlocked: false,
  micPaused: false,
  refused: false,
  draft: null,
  draftError: null,
  aiError: null,
  canRetryAi: false,
};

/**
 * One conversation per mounted page. The engine is rebuilt when the person or AI availability changes
 * (only before the conversation starts, in practice), and stopped on unmount, when the tab is hidden
 * and when the page is put in the back-forward cache.
 */
export function useTalk(overrides: Partial<Pick<TalkOptions, "speech" | "sendTurn" | "base">> = {}): UseTalk {
  const { user, aiAvailable, naturalVoiceAvailable, loading } = useSession();
  const name = user?.name ?? "";
  const area = user?.area ?? "";
  const signedIn = !!user;
  // The overrides of the first render are kept: tests and the gallery pass them once.
  const [initial] = useState(overrides);

  const engine = useMemo<TalkEngine | null>(() => {
    if (typeof window === "undefined") return null;
    return createTalkEngine({ user: signedIn ? { name, area } : null, aiAvailable, naturalVoice: signedIn && naturalVoiceAvailable, ...initial });
  }, [signedIn, name, area, aiAvailable, naturalVoiceAvailable, initial]);

  useEffect(() => {
    if (!engine) return;
    const pause = () => {
      if (document.hidden) engine.pause();
    };
    const leave = () => engine.pause();
    document.addEventListener("visibilitychange", pause);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", pause);
      window.removeEventListener("pagehide", leave);
      engine.dispose();
    };
  }, [engine]);

  const state = useSyncExternalStore(
    engine ? engine.subscribe : subscribeNothing,
    engine ? engine.getState : getServerState,
    getServerState,
  );

  const actions = useMemo(
    () => ({
      start: (options?: StartOptions) => engine?.start(options),
      sendText: (text: string) => engine?.sendText(text),
      retryAi: () => engine?.retryAi(),
      useGuided: () => engine?.useGuided(),
      resume: (fields?: TalkAnswers) => engine?.resume(fields),
      interrupt: () => engine?.interrupt(),
      end: () => engine?.end(),
    }),
    [engine],
  );

  return {
    ...state,
    ...actions,
    loading,
    aiNeedsSignIn: !signedIn && aiAvailable,
    needsArea: !loading && !area && !state.fields.area,
  };
}

function subscribeNothing(): () => void {
  return () => {};
}

function getServerState(): TalkState {
  return SERVER_STATE;
}
