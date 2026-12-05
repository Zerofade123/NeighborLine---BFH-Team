"use client";

import { Icon } from "@/components/ayllo/Icon";
import { VoiceOrb } from "@/components/ayllo/VoiceOrb";

import styles from "./landing.module.css";
import { usePauseOffscreen } from "./motion";

/*
  Three steps, three small scenes built from the real product pieces: the voice orb, a real
  MatchCard with its "Fits because" line, and the public pickup. The scenes are decoration
  (aria-hidden and inert); each step says the same thing in words.
*/
export function HowItWorks() {
  const ref = usePauseOffscreen<HTMLElement>();
  return (
    <section ref={ref} id="how-it-works" className={`${styles.band} ${styles.how}`} aria-labelledby="landing-how">
      <div className={styles.inner}>
        <div className={`${styles.sectionHead} ${styles.reveal}`}>
          <h2 id="landing-how" className={styles.h2}>
            How it works
          </h2>
          <p className={styles.text}>Three steps. The middle one is on Ayllo.</p>
        </div>

        <ol className={`${styles.steps} ${styles.stagger}`}>
          <li className={styles.step}>
            <div className={`${styles.scene} ${styles.sceneNight}`} aria-hidden="true" inert>
              <div className={styles.askScene}>
                <VoiceOrb state="listening" size="sm" label="Example voice button" hideText tabIndex={-1} />
                <p className={styles.typed}>
                  <span>Winter coat, size M, near Brooklyn College.</span>
                </p>
              </div>
            </div>
            <span className={styles.stepNumber}>1</span>
            <h3 className={styles.h3}>Ask</h3>
            <p className={styles.text}>Type it, say it or snap a photo. Ayllo writes the request and asks only what is missing.</p>
          </li>

          <li className={styles.step}>
            <div className={styles.scene} aria-hidden="true" inert>
              <div className={styles.matchScene}>
                <p className={styles.typed}><Icon name="sparkle" /> Your request + a neighbor’s offer</p>
                <p className={styles.text}>Item · details · neighborhood</p>
              </div>
            </div>
            <span className={styles.stepNumber}>2</span>
            <h3 className={styles.h3}>Get matched</h3>
            <p className={styles.text}>Ayllo checks every new post for you. It compares the category, the area and the details, and tells you why it fits.</p>
          </li>

          <li className={styles.step}>
            <div className={`${styles.scene} ${styles.sceneNight}`} aria-hidden="true" inert>
              <svg className={styles.pickupArt} viewBox="0 0 320 180" focusable="false">
                <path className={styles.pickupPath} d="M30 150 C80 150 110 110 160 96" pathLength={1} />
                <path className={styles.pickupPath} d="M290 40 C240 40 210 80 160 96" pathLength={1} />
                <rect className={styles.pickupPlace} x="128" y="62" width="64" height="52" rx="6" />
                <path className={styles.pickupRoof} d="M120 66 160 40 200 66Z" />
                <circle className={styles.pickupYou} cx="30" cy="150" r="9" />
                <circle className={styles.pickupGiver} cx="290" cy="40" r="9" />
                <text className={styles.pickupLabel} x="160" y="140" textAnchor="middle">
                  Library lobby
                </text>
              </svg>
            </div>
            <span className={styles.stepNumber}>3</span>
            <h3 className={styles.h3}>Pick up</h3>
            <p className={styles.text}>The giver chooses one neighbor. You meet in a public place, like a library lobby or a campus entrance.</p>
          </li>
        </ol>
      </div>
    </section>
  );
}
