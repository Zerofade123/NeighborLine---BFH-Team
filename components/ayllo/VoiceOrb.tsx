import type { ButtonHTMLAttributes, Ref } from "react";

import { Icon, type IconName } from "./Icon";
import styles from "./VoiceOrb.module.css";
import { cx } from "./cx";
import { VoiceOrbArt } from "./VoiceOrbArt";

export type VoiceOrbState = "idle" | "listening" | "thinking" | "speaking" | "error";

export interface VoiceOrbProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label" | "onClick"> {
  /** The conversation phase: `phase` from useTalk(). */
  state: VoiceOrbState;
  /** What a tap does now: `orbLabel` from useTalk() ("Start talking", "Stop listening and send"…). */
  label: string;
  /** One line under the state name: `status` from useTalk(), or the error text. */
  hint?: string;
  /** Explicit state text, e.g. "Microphone off" after the person pauses. */
  stateLabel?: string;
  /** Paused by the person: no activity rings and a muted microphone icon. */
  paused?: boolean;
  /** lg 160 px for the Talk screen, md 96 px for the landing hero, sm 56 px inline. */
  size?: "sm" | "md" | "lg";
  /** Called on tap: `interrupt` from useTalk(), or `start` before the conversation begins. */
  onPress?: () => void;
  /** Hide the written state under the orb when the page already writes it next to the orb. */
  hideText?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

const stateNames: Record<VoiceOrbState, string> = {
  idle: "Ready",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  error: "Something went wrong",
};

const stateIcons: Record<VoiceOrbState, IconName> = {
  idle: "mic",
  listening: "mic",
  thinking: "sparkle",
  speaking: "volume",
  error: "alert",
};

/**
 * The voice orb of Talk to Ayllo: one large button with five distinct states.
 * The only place in the product where gradients are allowed. The state is always written
 * as text too, so it never depends on color or motion.
 */
export function VoiceOrb({ state, label, hint, stateLabel, paused = false, size = "lg", onPress, hideText = false, className, disabled, ref, ...rest }: VoiceOrbProps) {
  return (
    <div className={cx(styles.wrap, styles[size], styles[state], paused && styles.paused, className)}>
      <button ref={ref} type="button" className={styles.orb} aria-label={label} disabled={disabled} onClick={onPress} {...rest}>
        <span className={styles.halo} aria-hidden="true" />
        <span className={styles.halo2} aria-hidden="true" />
        <span className={styles.core} aria-hidden="true">
          <VoiceOrbArt />
          <span className={styles.signal}>
          {paused ? <Icon name="micOff" className={styles.glyph} /> : state === "speaking" ? (
            <span className={styles.bars}>
              <span />
              <span />
              <span />
              <span />
              <span />
            </span>
          ) : state === "thinking" ? (
            <span className={styles.dots}>
              <span />
              <span />
              <span />
            </span>
          ) : (
            <Icon name={stateIcons[state]} className={styles.glyph} />
          )}
          </span>
        </span>
      </button>
      {hideText ? (
        <span className="ayllo-sr-only" role="status">
          {stateLabel ?? stateNames[state]}
        </span>
      ) : (
        <div className={styles.text}>
          <p className={styles.state} role="status">
            {stateLabel ?? stateNames[state]}
          </p>
          {hint ? <p className={styles.hint}>{hint}</p> : null}
        </div>
      )}
    </div>
  );
}
