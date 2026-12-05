"use client";

import { Button } from "@/components/ayllo/Button";
import { Icon } from "@/components/ayllo/Icon";

import styles from "./landing.module.css";
import { getStartedHref } from "./links";
import { Magnetic, usePauseOffscreen } from "./motion";

/** The phone introduction: Ayllo calls, you say yes, the call goes to the giver. */
export function CallScene() {
  const ref = usePauseOffscreen<HTMLElement>();
  return (
    <section ref={ref} className={`${styles.night} ${styles.band} ${styles.call}`} aria-labelledby="landing-call">
      <div className={`${styles.inner} ${styles.split}`}>
        <div className={styles.phoneWrap} aria-hidden="true">
          <div className={styles.phone}>
            <span className={styles.phoneNotch} />
            <p className={styles.phoneCaller}>
              <span className={styles.phoneAvatar}>
                <svg viewBox="0 0 32 32" focusable="false">
                  <circle cx="12" cy="16" r="10" />
                  <circle cx="23" cy="16" r="6" />
                </svg>
              </span>
              <strong>Ayllo</strong>
              <span className={styles.phoneState}>
                <span className={styles.phoneRinging}>Calling about your request</span>
                <span className={styles.phoneConnected}>Connecting you to the giver</span>
              </span>
            </p>
            <div className={styles.transcript}>
              <p className={styles.lineAyllo}>A neighbor near Brooklyn College is giving a winter coat, size M. Want me to put you through?</p>
              <p className={styles.lineYou}>Yes.</p>
            </div>
            <div className={styles.phoneButtons}>
              <span className={styles.decline}>
                <Icon name="close" />
              </span>
              <span className={styles.accept}>
                <Icon name="phone" />
              </span>
            </div>
          </div>
        </div>

        <div className={`${styles.copy} ${styles.reveal}`}>
          <h2 id="landing-call" className={styles.h2}>
            Your phone rings when it’s found.
          </h2>
          <p className={styles.text}>
            Turn calls on and Ayllo calls you as soon as a match appears. Say “yes” and the call goes straight to the giver. No refreshing, no checking the app.
          </p>
          <ul className={styles.facts}>
            <li>
              <Icon name="phone" size="sm" /> Calls only if you turn them on. Your phone number is optional.
            </li>
            <li>
              <Icon name="bell" size="sm" /> Rather not get calls? Your matches show up in the app too.
            </li>
          </ul>
          <div className={styles.ctas}>
            <Magnetic>
              <Button href={getStartedHref} variant="primary" size="lg" className={styles.ctaNight}>
                Get started, it’s free
              </Button>
            </Magnetic>
          </div>
        </div>
      </div>
    </section>
  );
}
