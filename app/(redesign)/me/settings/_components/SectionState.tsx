"use client";

import { Button } from "@/components/ayllo/Button";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { Skeleton, SkeletonGroup } from "@/components/ayllo/Skeleton";

import styles from "./settings.module.css";

/** A few skeleton rows with the footprint of a settings card body. */
export function SectionLoading({ label, rows = 2 }: { label: string; rows?: number }) {
  return (
    <SkeletonGroup label={label} className={styles.stack}>
      <Skeleton width="45%" />
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} variant="block" height="var(--control-md)" />
      ))}
    </SkeletonGroup>
  );
}

/** A failed load inside a card, with "Try again". */
export function SectionError({ title, message, onRetry }: { title: string; message?: string; onRetry: () => void }) {
  return (
    <EmptyState
      compact
      tone="error"
      headingLevel={3}
      title={title}
      description={message || "Please try again in a moment."}
      actions={
        <Button size="sm" iconStart="refresh" onClick={onRetry}>
          Try again
        </Button>
      }
    />
  );
}
