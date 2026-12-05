"use client";

import { Icon, type IconName } from "@/components/ayllo/Icon";

import styles from "./landing.module.css";
import { usePauseOffscreen } from "./motion";

/** What finding free things looks like today. The center tile is the switch: ask once. */
const noise: { text: string; icon: IconName }[] = [
  { text: "Scroll the group chat", icon: "refresh" },
  { text: "Post again", icon: "send" },
  { text: "Refresh", icon: "refresh" },
  { text: "Already taken", icon: "close" },
  { text: "Check another app", icon: "search" },
  { text: "Refresh", icon: "refresh" },
  { text: "Still nothing", icon: "clock" },
  { text: "Ask again tomorrow", icon: "refresh" },
];

export function Problem() {
  const ref = usePauseOffscreen<HTMLElement>();
  const tiles = [...noise.slice(0, 4), null, ...noise.slice(4)];
  return (
    <section ref={ref} className={`${styles.band} ${styles.problem}`} aria-labelledby="landing-problem">
      <div className={`${styles.inner} ${styles.split}`}>
        <div className={`${styles.copy} ${styles.reveal}`}>
          <h2 id="landing-problem" className={styles.h2}>
            Free things exist. Finding them is the hard part.
          </h2>
          <p className={styles.text}>
            A neighbor near you is about to give away the textbook, the coat or the chair you need. Today you find it by scrolling groups, posting, refreshing and
            hoping someone answers before it is gone.
          </p>
          <p className={styles.switchLine}>
            <strong>Ayllo flips it.</strong> You ask once, and the match comes to you.
          </p>
        </div>

        <ul className={styles.noise} aria-label="Searching today, and with Ayllo">
          {tiles.map((tile, index) =>
            tile ? (
              <li key={index} className={styles.noiseTile}>
                <span className={styles.noiseIcon} data-spin={tile.icon === "refresh" || undefined} aria-hidden="true">
                  <Icon name={tile.icon} size="sm" />
                </span>
                <span>{tile.text}</span>
              </li>
            ) : (
              <li key="once" className={styles.onceTile}>
                <span className={styles.onceIcon} aria-hidden="true">
                  <Icon name="check" />
                </span>
                <span>
                  <strong>Ask once.</strong> Ayllo watches for you.
                </span>
              </li>
            ),
          )}
        </ul>
      </div>
    </section>
  );
}
