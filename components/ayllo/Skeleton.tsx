import type { CSSProperties } from "react";

import styles from "./Skeleton.module.css";
import { cx } from "./cx";

export interface SkeletonProps {
  /** text: one line of text · block: a rectangle (photo, card) · circle: an avatar. */
  variant?: "text" | "block" | "circle";
  /** CSS width, e.g. "60%" or "12ch". Defaults to 100%. */
  width?: string;
  /** CSS height for a block, or an aspect ratio through `ratio`. */
  height?: string;
  /** Aspect ratio for a block, e.g. "4 / 5" for an item photo. */
  ratio?: string;
  className?: string;
}

/**
 * A placeholder with the size of what is loading, so nothing jumps when the data arrives.
 * Decorative: wrap a group of skeletons in <SkeletonGroup label="Loading matches">.
 */
export function Skeleton({ variant = "text", width, height, ratio, className }: SkeletonProps) {
  const style: CSSProperties = { width, height, aspectRatio: ratio };
  return <span className={cx(styles.skeleton, styles[variant], className)} style={style} aria-hidden="true" />;
}

/** Announces "Loading…" once for a whole group of skeletons. */
export function SkeletonGroup({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="ayllo-sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Same footprint as <ItemCard>. */
export function ItemCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cx(styles.itemCard, className)} aria-hidden="true">
      <Skeleton variant="block" ratio="4 / 5" />
      <Skeleton width="55%" />
      <Skeleton width="85%" className={styles.title} />
    </div>
  );
}

/** Same footprint as <MatchCard>. */
export function MatchCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cx(styles.matchCard, className)} aria-hidden="true">
      <Skeleton variant="block" ratio="4 / 5" />
      <div className={styles.lines}>
        <Skeleton width="30%" />
        <Skeleton width="80%" className={styles.title} />
        <Skeleton width="65%" />
        <Skeleton width="45%" />
      </div>
    </div>
  );
}
