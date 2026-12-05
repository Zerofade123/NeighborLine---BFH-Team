import type { ReactNode } from "react";

import styles from "./EmptyState.module.css";
import { Icon, type IconName } from "./Icon";
import { cx } from "./cx";

export interface EmptyStateProps {
  icon?: IconName;
  /** What is true right now: "Nothing matches yet". */
  title: string;
  /** What happens next, or what the person can do: "Ayllo is watching new posts for you." */
  description?: ReactNode;
  /** One primary Button, optionally one secondary. */
  actions?: ReactNode;
  /** More content under the actions: saved needs, near matches. An empty state is never a blank box. */
  children?: ReactNode;
  /** "error" for a failed load: pair it with a "Try again" button. */
  tone?: "default" | "error";
  /** Left-aligned and compact, for use inside a card or a list. */
  compact?: boolean;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

/** What a list shows when it has nothing to show, and what an area shows when loading failed. */
export function EmptyState({ icon = "box", title, description, actions, children, tone = "default", compact = false, headingLevel = 2, className }: EmptyStateProps) {
  const Heading = ("h" + headingLevel) as "h2" | "h3" | "h4";
  return (
    <div className={cx(styles.empty, compact && styles.compact, tone === "error" && styles.error, className)} role={tone === "error" ? "alert" : undefined}>
      <span className={styles.icon} aria-hidden="true">
        <Icon name={tone === "error" ? "alert" : icon} size="lg" />
      </span>
      <Heading className={styles.title}>{title}</Heading>
      {description ? <p className={styles.description}>{description}</p> : null}
      {actions ? <div className={styles.actions}>{actions}</div> : null}
      {children ? <div className={styles.more}>{children}</div> : null}
    </div>
  );
}
