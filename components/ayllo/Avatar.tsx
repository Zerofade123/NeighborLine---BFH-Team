import styles from "./Avatar.module.css";
import { cx } from "./cx";

export interface AvatarProps {
  /** First name. Only its first letter is shown: Ayllo has no profile photos. */
  name: string;
  /** sm 24 px, md 32 px, lg 48 px. */
  size?: "sm" | "md" | "lg";
  /** primary for the signed-in person, neutral for neighbors. */
  tone?: "neutral" | "primary" | "accent";
  className?: string;
}

/** A neighbor shown as an initial in a circle. Decorative: put the name next to it in text. */
export function Avatar({ name, size = "md", tone = "neutral", className }: AvatarProps) {
  const letter = (name.trim()[0] ?? "N").toUpperCase();
  return (
    <span className={cx(styles.avatar, styles[size], styles[tone], className)} aria-hidden="true">
      {letter}
    </span>
  );
}
