"use client";

import { Icon } from "@/components/ayllo/Icon";
import { Photo } from "@/components/ayllo/Photo";

import styles from "./landing.module.css";
import { usePauseOffscreen } from "./motion";

/** The three ways to ask, then the giver's side: one photo becomes a post. */
export function WaysToAsk() {
  const ref = usePauseOffscreen<HTMLElement>();
  return (
    <section ref={ref} className={`${styles.band} ${styles.ways}`} aria-labelledby="landing-ways">
      <div className={styles.inner}>
        <div className={`${styles.sectionHead} ${styles.reveal}`}>
          <h2 id="landing-ways" className={styles.h2}>
            Ask the way you talk.
          </h2>
          <p className={styles.text}>However you ask, Ayllo turns it into a clear request and keeps looking for you.</p>
        </div>

        <ul className={`${styles.wayList} ${styles.stagger}`}>
          <li className={styles.way}>
            <div className={styles.wayDemo} aria-hidden="true">
              <p className={styles.fakeInput}>
                <span className={styles.caretText}>TI-84 calculator for stats</span>
              </p>
              <p className={styles.aiChip}>
                <Icon name="sparkle" size="sm" />
                Looking for a graphing calculator
              </p>
            </div>
            <h3 className={styles.h3}>
              <Icon name="keyboard" /> Type
            </h3>
            <p className={styles.text}>A few words are enough. Ayllo fills in the title and the category.</p>
          </li>

          <li className={styles.way}>
            <div className={styles.wayDemo} aria-hidden="true">
              <p className={`${styles.say} ${styles.sayAyllo}`}>What size do you wear?</p>
              <p className={`${styles.say} ${styles.sayYou}`}>Medium, please.</p>
            </div>
            <h3 className={styles.h3}>
              <Icon name="mic" /> Talk
            </h3>
            <p className={styles.text}>Have a short conversation with Ayllo. It only asks for what is missing.</p>
          </li>

          <li className={styles.way}>
            <div className={`${styles.wayDemo} ${styles.snapDemo}`} aria-hidden="true">
              <span className={styles.scanFrame}>
                <Photo src="/demo/calculator.svg" alt="" ratio="1/1" />
                <span className={styles.scanLine} />
              </span>
              <p className={styles.aiChip}>
                <Icon name="sparkle" size="sm" />
                Graphing calculator
              </p>
            </div>
            <h3 className={styles.h3}>
              <Icon name="camera" /> Snap a photo
            </h3>
            <p className={styles.text}>Show Ayllo what you need. It writes the request from the picture.</p>
          </li>
        </ul>

        <div className={`${styles.give} ${styles.reveal}`}>
          <div className={styles.giveCopy}>
            <h3 className={styles.h2Small}>Giving takes one photo.</h3>
            <p className={styles.text}>
              Take a picture of the thing you no longer need. Ayllo recognizes it and writes the post for you: title, description and category. You check it, edit
              anything, and post.
            </p>
          </div>
          <div className={styles.giveDemo} aria-hidden="true">
            <span className={styles.scanFrame}>
              <Photo src="/images/chair.jpg" alt="" ratio="4/5" sizes="200px" />
              <span className={styles.scanLine} />
            </span>
            <dl className={styles.draft}>
              <div>
                <dt>Title</dt>
                <dd>Grey reading chair</dd>
              </div>
              <div>
                <dt>Category</dt>
                <dd>Furniture</dd>
              </div>
              <div>
                <dt>Description</dt>
                <dd>A comfortable chair for a desk or a reading corner. Solid wooden legs, no wobble.</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
