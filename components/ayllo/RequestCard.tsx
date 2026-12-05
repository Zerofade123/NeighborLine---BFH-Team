import type { ReactNode } from "react";

import { categoryIcon, categoryLabel, guessCategory } from "@/lib/client/categories";
import type { TalkFields } from "@/lib/client/types";

import { Icon, type IconName } from "./Icon";
import styles from "./RequestCard.module.css";
import { cx } from "./cx";

export interface RequestCardProps {
  /** `fields` from useTalk(): what Ayllo has understood so far. */
  fields: Partial<TalkFields>;
  /** Category to show. Defaults to a guess from the item and details. */
  category?: string;
  /** True while the conversation is running: empty rows show "Listening for this" and the card announces updates. */
  live?: boolean;
  /** "Within 3 mi" or similar, appended to the neighborhood. */
  radiusNote?: string;
  title?: string;
  /** Buttons under the card, e.g. "Review and publish". */
  footer?: ReactNode;
  headingLevel?: 2 | 3;
  className?: string;
}

interface Row {
  key: string;
  label: string;
  icon: IconName;
  value: string;
  /** Shown when the row is still empty and the conversation is over. */
  empty: string;
}

/**
 * The request as it takes shape during Talk to Ayllo: item, category, details, pickup, first name.
 * Rows fill in live as the conversation goes. Nothing here is published: the person confirms on the summary.
 */
export function RequestCard({ fields, category, live = false, radiusNote, title = "Your request", footer, headingLevel = 2, className }: RequestCardProps) {
  const Heading = ("h" + headingLevel) as "h2" | "h3";
  const item = (fields.item ?? "").trim();
  const details = (fields.details ?? "").trim();
  const guessed = category ?? (item ? guessCategory(item + " " + details) : "");
  const area = (fields.area ?? "").trim();
  const rows: Row[] = [
    { key: "item", label: "Item", icon: "search", value: item, empty: "Not said yet" },
    { key: "category", label: "Category", icon: guessed ? categoryIcon(guessed) : "box", value: guessed ? categoryLabel(guessed) : "", empty: "Follows the item" },
    { key: "details", label: "Details", icon: "info", value: details, empty: "None" },
    { key: "pickup", label: "Pickup", icon: "calendar", value: (fields.pickup ?? "").trim(), empty: "To be agreed privately" },
    { key: "area", label: "Near", icon: "pin", value: area ? area + (radiusNote ? " · " + radiusNote : "") : "", empty: "Set in My area" },
    { key: "name", label: "First name", icon: "user", value: (fields.name ?? "").trim(), empty: "Not said yet" },
  ];
  const filled = rows.filter((row) => row.value).length;

  return (
    <section className={cx(styles.card, className)} aria-live={live ? "polite" : undefined}>
      <header className={styles.header}>
        <Heading className={styles.title}>{title}</Heading>
        <span className={styles.progress}>
          {filled} of {rows.length}
        </span>
      </header>
      <dl className={styles.rows}>
        {rows.map((row) => (
          <div key={row.key} className={cx(styles.row, row.value ? styles.filled : undefined)}>
            <dt className={styles.term}>
              <span className={styles.mark} aria-hidden="true">
                <Icon name={row.value ? "check" : row.icon} size="sm" />
              </span>
              {row.label}
            </dt>
            {/* The key restarts the highlight each time the value changes. */}
            <dd key={row.value} className={cx(styles.value, !row.value && styles.waiting)}>
              {row.value || (live ? "Listening for this" : row.empty)}
            </dd>
          </div>
        ))}
      </dl>
      {footer ? <footer className={styles.footer}>{footer}</footer> : null}
    </section>
  );
}
