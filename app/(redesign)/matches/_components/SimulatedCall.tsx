"use client";

import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ayllo/Badge";
import { Button } from "@/components/ayllo/Button";
import { CaptionFeed } from "@/components/ayllo/CaptionFeed";
import { VoiceOrb, type VoiceOrbState } from "@/components/ayllo/VoiceOrb";
import { firstName, needItem, summarizeMatch } from "@/lib/client/format";
import type { Match } from "@/lib/client/types";
import type { TalkCaption } from "@/lib/client/talk/engine";

import styles from "./SimulatedCall.module.css";

type Step = "closed" | "ready" | "intro" | "asking" | "answered";

/**
 * "Try a simulated call": a scripted demo of the phone introduction, played in the page.
 * Three steps (intro, yes, no). It never places a call and never sends anything.
 */
export function SimulatedCall({ match, userName }: { match: Match; userName: string }) {
  const [step, setStep] = useState<Step>("closed");
  const [phase, setPhase] = useState<VoiceOrbState>("idle");
  const [captions, setCaptions] = useState<TalkCaption[]>([]);
  const timers = useRef<number[]>([]);
  const nextId = useRef(0);

  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);

  const giver = firstName(match.item.name);
  const wanted = needItem(match.needTitle) || "request";
  const summary = summarizeMatch(match);
  const where = match.item.area + (summary.distance && summary.distance !== "same neighborhood" ? ", " + summary.distance + " from you" : "");
  const aWanted = (/^[aeiou]/i.test(wanted) ? "an " : "a ") + wanted;

  function later(ms: number, run: () => void) {
    timers.current.push(window.setTimeout(run, ms));
  }

  function say(speaker: TalkCaption["speaker"], text: string) {
    nextId.current += 1;
    const id = nextId.current;
    setCaptions((current) => [...current, { id, speaker, text }]);
  }

  function reset() {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
    setCaptions([]);
    setPhase("idle");
  }

  function start() {
    reset();
    setStep("intro");
    setPhase("thinking");
    later(700, () => {
      setPhase("speaking");
      say("ayllo", "Hi " + firstName(userName) + ", this is Ayllo. " + giver + " is giving away " + match.item.title + ". Pickup is near " + where + ". It fits your request for " + aWanted + ". Would you like it?");
    });
    later(2600, () => {
      setPhase("listening");
      setStep("asking");
    });
  }

  function answer(yes: boolean) {
    setStep("answered");
    say("you", yes ? "Yes, I'd like it." : "No, thanks.");
    setPhase("thinking");
    later(700, () => {
      setPhase("speaking");
      say(
        "ayllo",
        yes
          ? "Great. I'll tell " + giver + " you're interested. " + giver + " chooses one neighbor, then you agree on a public place for pickup."
          : "No problem. I'll keep watching new posts for your " + wanted + ".",
      );
    });
    later(2400, () => {
      setPhase("idle");
      say("note", "End of the simulation. No call was placed and nothing was sent.");
    });
  }

  if (step === "closed") {
    return (
      <div className={styles.teaser}>
        <div className={styles.teaserText}>
          <p className={styles.teaserTitle}>Hear how a call would sound</p>
          <p className={styles.muted}>Calls are off. A short simulation shows what Ayllo would say.</p>
        </div>
        <Button variant="quiet" size="sm" iconStart="phone" onClick={() => setStep("ready")}>
          Try a simulated call
        </Button>
      </div>
    );
  }

  const orbLabel = step === "ready" ? "Start the simulated call" : step === "asking" ? "Waiting for your answer" : "Simulated call in progress";
  const hint = step === "ready" ? "Tap to start. Nothing is dialed." : step === "asking" ? "Answer with a button below." : step === "answered" && phase === "idle" ? "Simulation finished." : "Simulation";

  return (
    <section className={styles.call} aria-labelledby="sim-call-title">
      <header className={styles.head}>
        <h3 id="sim-call-title" className={styles.title}>
          Simulated call
        </h3>
        <Badge tone="accent" icon="phone">
          Simulation
        </Badge>
      </header>
      <div className={styles.body}>
        <VoiceOrb state={phase} size="sm" label={orbLabel} hint={hint} onPress={step === "ready" ? start : undefined} disabled={step !== "ready"} />
        <CaptionFeed captions={captions} userName={firstName(userName)} placeholder="Ayllo's words and yours appear here." className={styles.feed} />
      </div>
      <div className={styles.controls}>
        {step === "ready" ? (
          <Button variant="primary" size="sm" onClick={start}>
            Start the simulation
          </Button>
        ) : null}
        {step === "asking" ? (
          <>
            <Button variant="primary" size="sm" onClick={() => answer(true)}>
              Say yes
            </Button>
            <Button variant="secondary" size="sm" onClick={() => answer(false)}>
              Say no
            </Button>
          </>
        ) : null}
        {step === "answered" && phase === "idle" ? (
          <Button variant="secondary" size="sm" iconStart="refresh" onClick={start}>
            Start over
          </Button>
        ) : null}
        <Button
          variant="quiet"
          size="sm"
          onClick={() => {
            reset();
            setStep("closed");
          }}
        >
          Close
        </Button>
      </div>
      <p className={styles.muted}>No call is placed. Your number is never used in a simulation.</p>
    </section>
  );
}
