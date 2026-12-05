import Link from "next/link";

import styles from "./Logo.module.css";
import { cx } from "./cx";

export interface LogoProps {
  /** Where the logo links to. Pass null for a plain, non-link logo. */
  href?: string | null;
  size?: "md" | "lg";
  className?: string;
}

/** The Ayllo wordmark: two connected homes, sharing one neighborhood. */
export function Logo({ href = "/", size = "md", className }: LogoProps) {
  const content = (
    <>
      <svg className={styles.mark} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <rect className={styles.tile} x="2" y="2" width="44" height="44" rx="14" />
        <path className={styles.home} d="M11 27L21 17L31 27M14 25V34H24" />
        <path className={styles.neighbor} d="M22 25L30 17L38 25M25 23V34H35V25" />
        <path className={styles.home} d="M20 34H29" />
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
