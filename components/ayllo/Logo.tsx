import Link from "next/link";

import styles from "./Logo.module.css";
import { cx } from "./cx";

export interface LogoProps {
  /** Where the logo links to. Pass null for a plain, non-link logo. */
  href?: string | null;
  size?: "md" | "lg";
  className?: string;
}

/** The Ayllo wordmark: two neighbors, one passing something to the other. */
export function Logo({ href = "/", size = "md", className }: LogoProps) {
  const content = (
    <>
      <svg className={styles.mark} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <circle className={styles.neighbor} cx="12" cy="16" r="10" />
        <circle className={styles.gift} cx="23" cy="16" r="6" />
      </svg>
      <span className={styles.word}>Ayllo</span>
    </>
  );
  const classes = cx(styles.logo, styles[size], className);
  return href === null ? (
    <span className={classes}>{content}</span>
  ) : (
    <Link href={href} className={classes} aria-label="Ayllo, home">
      {content}
    </Link>
  );
}
