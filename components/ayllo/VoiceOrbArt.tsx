import { useId } from "react";
import styles from "./VoiceOrb.module.css";

/** Three woven paths: separate neighbors meeting in one shared place. */
export function VoiceOrbArt() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={styles.art} viewBox="0 0 200 200" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={id + "-body"} cx=".28" cy=".2" r=".95">
          <stop stopColor="var(--voice-light)" />
          <stop offset="1" stopColor="var(--voice-dark)" />
        </radialGradient>
        <linearGradient id={id + "-thread"} x1="45" y1="40" x2="150" y2="155" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--voice-thread-light)" />
          <stop offset=".52" stopColor="var(--voice-thread)" />
          <stop offset="1" stopColor="var(--voice-thread-dark)" />
        </linearGradient>
      </defs>
      <path className={styles.shell} d="M100 9C139-1 189 30 188 75C210 119 177 178 132 185C92 209 31 181 18 140C-7 102 17 42 60 25C73 11 87 8 100 9Z" fill={`url(#${id}-body)`} />
      <path d="M61 29C29 43 13 82 24 113" stroke="white" strokeOpacity=".2" strokeWidth="1.2" strokeLinecap="round" />
      <g className={styles.weave} stroke={`url(#${id}-thread)`} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
        <path d="M100 96C65 99 46 77 57 57C71 32 108 40 110 65C111 78 105 88 100 96Z" />
        <path d="M100 96C65 99 46 77 57 57C71 32 108 40 110 65C111 78 105 88 100 96Z" transform="rotate(120 100 100)" opacity=".8" />
        <path d="M100 96C65 99 46 77 57 57C71 32 108 40 110 65C111 78 105 88 100 96Z" transform="rotate(240 100 100)" opacity=".62" />
      </g>
      <circle cx="100" cy="101" r="23" fill="var(--voice-dark)" fillOpacity=".9" />
      <circle className={styles.seed} cx="158" cy="65" r="3" fill="var(--voice-thread-light)" />
      <circle cx="43" cy="139" r="2" fill="var(--voice-thread-light)" fillOpacity=".65" />
    </svg>
  );
}
