"use client";

import { Button } from "@/components/ayllo/Button";
import { Icon } from "@/components/ayllo/Icon";

import { Facade } from "./Facade";
import styles from "./landing.module.css";
import { getStartedHref } from "./links";
import { Magnetic, usePauseOffscreen } from "./motion";

export function Hero({ paused, onTogglePause }: { paused: boolean; onTogglePause: () => void }) {
  const ref = usePauseOffscreen<HTMLElement>();
  return (
    <section ref={ref} className={`${styles.night} ${styles.hero}`} aria-labelledby="landing-title">
      <div className={styles.heroInner}>
        <div className={styles.heroCopy}>
          <h1 id="landing-title" className={styles.heroTitle}>
            <span className={styles.heroLine}>Ask once.</span> <span className={styles.heroLine}>Ayllo comes to you.</span>
          </h1>
          <p className={styles.heroLede}>
            Free things from your neighbors in New York City. Tell Ayllo what you need one time. It watches every new post and calls you when a neighbor has it.
          </p>
          <div className={styles.ctas}>
            <Magnetic>
              <Button href={getStartedHref} variant="primary" size="lg" className={styles.ctaNight}>
                Get started, it’s free
              </Button>
            </Magnetic>
          </div>
          <p className={styles.heroMeta}>
            <Icon name="shield" size="sm" />
            <span>Always free. Phone optional. Calls only if you opt in.</span>
          </p>
          {/* WCAG 2.2.2: anything that moves for more than 5 s can be paused. */}
          <button type="button" className={styles.pause} onClick={onTogglePause} aria-pressed={paused}>
            {paused ? "Play animations" : "Pause animations"}
          </button>
        </div>

        <div className={styles.heroArt}>
          <Facade />
        </div>
      </div>
      <div className={styles.sidewalk} aria-hidden="true" />
    </section>
  );
}
