import type { ReactNode } from "react";

import styles from "./Badge.module.css";
import { Icon, type IconName } from "./Icon";
import { cx } from "./cx";

export interface BadgeProps {
  /**
   * neutral: plain facts · primary: brand · accent: something new (a new match) ·
   * success / warning / danger: outcomes · example: demo content, the only badge allowed on a photo.
   */
  tone?: "neutral" | "primary" | "accent" | "success" | "warning" | "danger" | "example";
  icon?: IconName;
  children: ReactNode;
  className?: string;
}

/** A short, non-interactive label. There is no "Free" badge: everything on Ayllo is free. */
export function Badge({ tone = "neutral", icon, children, className }: BadgeProps) {
  return (
    <span className={cx(styles.badge, styles[tone], className)}>
      {icon ? <Icon name={icon} size="sm" /> : null}
      {children}
    </span>
  );
}

export interface CountBadgeProps {
  count: number;
  /** Read after the number, e.g. "unread matches". */
  label: string;
  className?: string;
}

/** A marigold counter for navigation items. Renders nothing at 0, "9+" above 9. */
export function CountBadge({ count, label, className }: CountBadgeProps) {
  if (count <= 0) return null;
  return (
    <span className={cx(styles.count, className)}>
      <span aria-hidden="true">{count > 9 ? "9+" : count}</span>
      <span className="ayllo-sr-only">
        {count} {label}
      </span>
    </span>
  );
}
