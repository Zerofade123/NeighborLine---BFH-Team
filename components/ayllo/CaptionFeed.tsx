"use client";

import { useEffect, useRef } from "react";

import type { TalkCaption } from "@/lib/client/talk/engine";

import styles from "./CaptionFeed.module.css";
import { Icon } from "./Icon";
import { cx } from "./cx";

export interface CaptionFeedProps {
  /** `captions` from useTalk(): what Ayllo said, what the person said, and notes. */
  captions: readonly TalkCaption[];
  /** The person's first name, shown instead of "You". */
  userName?: string;
  /** Shown before the first caption. */
  placeholder?: string;
  className?: string;
}

/**
 * Live captions for both sides of the conversation. It is a polite live region:
 * screen readers hear each new line of Ayllo, and the feed keeps the newest line in view.
 */
export function CaptionFeed({ captions, userName, placeholder = "Captions appear here as you talk.", className }: CaptionFeedProps) {
  const end = useRef<HTMLDivElement>(null);
  const count = captions.length;
  const lastText = captions[count - 1]?.text;

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    end.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [count, lastText]);

  return (
    <div className={cx(styles.feed, className)} role="log" aria-live="polite" aria-relevant="additions text" aria-label="Conversation captions" tabIndex={0}>
      {count === 0 ? <p className={styles.placeholder}>{placeholder}</p> : null}
      {captions.map((caption) =>
        caption.speaker === "note" ? (
          <p key={caption.id} className={styles.note}>
            <Icon name="info" size="sm" />
            <span>{caption.text}</span>
          </p>
        ) : (
          <div key={caption.id} className={cx(styles.row, styles[caption.speaker], caption.pending && styles.pending, caption.refusal && styles.refusal)}>
            <p className={styles.speaker}>{caption.speaker === "ayllo" ? "Ayllo" : userName || "You"}</p>
            <p className={styles.text}>
              {caption.text}
              {caption.pending ? <span className={styles.ellipsis} aria-hidden="true">…</span> : null}
            </p>
          </div>
        ),
      )}
      <div ref={end} />
    </div>
  );
}
