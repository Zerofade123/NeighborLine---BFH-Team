import { Icon } from "@/components/ayllo/Icon";

import styles from "./landing.module.css";

const studentNeeds = ["Textbooks", "Calculators", "Winter coats", "Groceries", "Furniture"];

export function Audiences() {
  return (
    <section className={`${styles.band} ${styles.audiences}`} aria-labelledby="landing-audiences">
      <div className={styles.inner}>
        <div className={`${styles.sectionHead} ${styles.reveal}`}>
          <h2 id="landing-audiences" className={styles.h2}>
            For CUNY students. For every neighbor.
          </h2>
        </div>

        <div className={`${styles.audienceGrid} ${styles.stagger}`}>
          <article className={`${styles.audience} ${styles.audienceStudents}`}>
            <span className={styles.audienceIcon} aria-hidden="true">
              <Icon name="books" size="lg" />
            </span>
            <h3 className={styles.h2Small}>Students</h3>
            <p className={styles.text}>
              The textbook with the right edition, a graphing calculator, a winter coat, groceries for the week. Pick your campus as your area: BMCC, Hunter,
              Brooklyn College, Queens College, City College.
            </p>
            <ul className={styles.tags} aria-label="What students ask for">
              {studentNeeds.map((need) => (
                <li key={need}>{need}</li>
              ))}
            </ul>
          </article>

          <article className={`${styles.audience} ${styles.audienceNeighbors}`}>
            <span className={styles.audienceIcon} aria-hidden="true">
              <Icon name="home" size="lg" />
            </span>
            <h3 className={styles.h2Small}>Neighbors</h3>
            <p className={styles.text}>
              Clear a closet, pass on the chair you no longer use, or ask for the thing your family needs. Ayllo is open to every New Yorker, and it stays free.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
