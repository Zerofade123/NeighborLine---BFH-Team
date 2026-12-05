"use client";

import { useEffect, useRef, useState } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { CaptionFeed } from "@/components/ayllo/CaptionFeed";
import { Icon } from "@/components/ayllo/Icon";
import { MatchCard } from "@/components/ayllo/MatchCard";
import { VoiceOrb, type VoiceOrbState } from "@/components/ayllo/VoiceOrb";
import { exampleDemo } from "@/lib/client/examples";
import { firstName } from "@/lib/client/format";
import type { TalkCaption } from "@/lib/client/talk/engine";

import styles from "./landing.module.css";

/*
  The live demo beside the hero, built in code from `exampleDemo`: the student's need appears as a
  caption, Ayllo answers, then a match card slides in. It loops slowly, pauses on hover, on focus,
  when the person presses "Pause demo" and while the captions are not fully on screen (CaptionFeed
  keeps its newest line in view, which must never scroll the page). With reduced motion only the
  final frame is drawn. The drawing is hidden from assistive technology; a sentence describes it.
*/

interface Frame {
  /** How long this frame stays on screen, in milliseconds. */
  hold: number;
  orb: VoiceOrbState;
  captions: TalkCaption[];
  match: boolean;
}

const words = exampleDemo.spoken.split(" ");
const heard: TalkCaption = { id: 1, speaker: "you", text: words.slice(0, Math.ceil(words.length / 2)).join(" "), pending: true };
const said: TalkCaption = { id: 1, speaker: "you", text: exampleDemo.spoken };
const reply: TalkCaption = { id: 2, speaker: "ayllo", text: exampleDemo.reply };

const frames: Frame[] = [
  { hold: 1400, orb: "idle", captions: [], match: false },
  { hold: 1100, orb: "listening", captions: [heard], match: false },
  { hold: 900, orb: "listening", captions: [said], match: false },
  { hold: 900, orb: "thinking", captions: [said], match: false },
  { hold: 1600, orb: "speaking", captions: [said, reply], match: false },
  { hold: 7000, orb: "idle", captions: [said, reply], match: true },
];
const FINAL = frames.length - 1;

const orbWords: Record<VoiceOrbState, string> = {
  idle: "Ready",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  error: "Something went wrong",
};

const item = exampleDemo.match.item;
const description =
  "Example of Ayllo at work. A student says: “" +
  exampleDemo.spoken +
  "” Ayllo answers: “" +
  exampleDemo.reply +
  "” Then a match arrives: " +
  item.title +
  ", from " +
  firstName(item.name) +
  " at " +
  item.area +
  ", " +
  exampleDemo.distance +
  " away.";

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

export function HeroDemo() {
  const reduced = useReducedMotion();
  // Start on the complete picture; the loop replays it from the first caption.
  const [index, setIndex] = useState(FINAL);
  const [loop, setLoop] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const feedRef = useRef<HTMLDivElement>(null);

  // Play only while the whole caption area is on screen.
  useEffect(() => {
    const target = feedRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.intersectionRatio >= 0.99), { threshold: [0, 0.99, 1] });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  const playing = !reduced && !stopped && !hovered && !focused && visible;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (index === FINAL) {
        setIndex(0);
        setLoop((count) => count + 1);
      } else {
        setIndex(index + 1);
      }
    }, frames[index].hold);
    return () => window.clearTimeout(timer);
  }, [playing, index]);

  const frame = reduced ? frames[FINAL] : frames[index];

  return (
    <figure
      className={styles.demo}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <div className={styles.demoFrame} aria-hidden="true" inert>
        <div className={styles.demoHead}>
          <VoiceOrb state={frame.orb} size="sm" label="Example voice button" hideText tabIndex={-1} />
          <div className={styles.demoHeadText}>
            <strong>Talk to Ayllo</strong>
            <span>{orbWords[frame.orb]}</span>
          </div>
        </div>

        <div ref={feedRef} className={styles.demoFeed}>
          <CaptionFeed captions={frame.captions} placeholder="Say what you need, in your own words." />
        </div>

        <div className={styles.demoMatch}>
          <p className={styles.demoMatchLabel} data-shown={frame.match || undefined}>
            <Icon name="bell" size="sm" />
            <span>A match for you</span>
          </p>
          <div className={frame.match ? undefined : styles.demoHidden}>
            <MatchCard
              key={frame.match ? "shown-" + loop : "waiting"}
              match={exampleDemo.match}
              href={routes.board}
              distance={exampleDemo.distance}
              animateIn={frame.match && !reduced && loop > 0}
              headingLevel={3}
            />
          </div>
        </div>
      </div>

      <figcaption className="ayllo-sr-only">{description}</figcaption>

      {reduced ? null : (
        <button type="button" className={styles.demoToggle} onClick={() => setStopped((value) => !value)}>
          {stopped ? "Play demo" : "Pause demo"}
        </button>
      )}
    </figure>
  );
}
