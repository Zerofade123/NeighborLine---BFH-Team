import type { SpeakHandle } from "./speech.ts";

export interface AudioPlayer {
  src: string;
  onended: (() => void) | null;
  onerror: (() => void) | null;
  play(): Promise<void>;
  pause(): void;
}
export interface NaturalSpeechRoot {
  fetch: typeof fetch;
  Audio: new (url: string) => AudioPlayer;
  URL: { createObjectURL(blob: Blob): string; revokeObjectURL(url: string): void };
}

/** Stop cancels both the HTTP request and playback. Neither cancellation nor a late reply can resume speech. */
export function speakNaturally(root: NaturalSpeechRoot, text: string, onDone: () => void, fallback: (finished: () => void) => SpeakHandle): SpeakHandle {
  const controller = new AbortController();
  let done = false, stopped = false, objectUrl = "";
  let player: AudioPlayer | null = null, browser: SpeakHandle | null = null;
  let timeout: ReturnType<typeof setTimeout>;
  function release() {
    clearTimeout(timeout);
    controller.abort();
    if (player) { player.onended = player.onerror = null; player.pause(); player.src = ""; player = null; }
    if (objectUrl) { root.URL.revokeObjectURL(objectUrl); objectUrl = ""; }
  }
  function finish() {
    if (done || stopped) return;
    done = true; release(); onDone();
  }
  function useBrowser() {
    if (done || stopped || browser) return;
    release();
    browser = fallback(finish);
  }
  timeout = setTimeout(useBrowser, 25000);
  void (async () => {
    try {
      const response = await root.fetch("/api/speech", {
        method: "POST", credentials: "same-origin", cache: "no-store", signal: controller.signal,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, consent: true }),
      });
      if (done || stopped || browser) return;
      if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/")) { useBrowser(); return; }
      const blob = await response.blob();
      if (done || stopped || browser) return;
      objectUrl = root.URL.createObjectURL(blob);
      player = new root.Audio(objectUrl);
      player.onended = finish;
      player.onerror = useBrowser;
      clearTimeout(timeout);
      timeout = setTimeout(useBrowser, 45000);
      await player.play();
    } catch { if (!done && !stopped && !browser) useBrowser(); }
  })();
  return {
    skip() { if (done || stopped) return; browser?.stop(); finish(); },
    stop() { if (done || stopped) return; stopped = true; release(); browser?.stop(); },
  };
}
