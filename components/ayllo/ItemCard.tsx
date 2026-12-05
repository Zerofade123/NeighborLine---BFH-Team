import Link from "next/link";

import { categoryIcon } from "@/lib/client/categories";
import { firstName, giverLine } from "@/lib/client/format";
import type { Listing } from "@/lib/client/types";

import { Avatar } from "./Avatar";
import { Badge } from "./Badge";
import { Icon } from "./Icon";
import styles from "./ItemCard.module.css";
import { Photo } from "./Photo";
import { cx } from "./cx";

export interface ItemCardProps {
  item: Listing;
  /** Where the card leads. Defaults to /item/<id>. */
  href?: string;
  /** The larger card that opens a row group on the board: wider, with the description. */
  featured?: boolean;
  /** Load the photo eagerly: only for the first cards above the fold. */
  priority?: boolean;
  /** Heading level of the title, to fit the page outline. */
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

/**
 * One listing on the board. The giver comes first ("From Maya · Harlem"), then the title.
 * Items show a 4:5 photo; requests ("Neighbors asking") have no photo and show what is needed.
 * There is no "Free" badge. Demo content carries an "Example" badge.
 */
export function ItemCard({ item, href, featured = false, priority = false, headingLevel = 3, className }: ItemCardProps) {
  const Heading = ("h" + headingLevel) as "h2" | "h3" | "h4";
  const target = href ?? "/item/" + encodeURIComponent(item.id);
  const reserved = item.status === "reserved";

  if (item.kind === "request") {
    return (
      <article className={cx(styles.card, styles.request, featured && styles.featured, className)}>
        <p className={styles.giver}>
          <Avatar name={item.name} size="sm" />
          <span className={styles.giverText}>
            {item.mine ? "You are" : firstName(item.name) + " is"} looking for{item.area ? " · " + item.area : ""}
          </span>
        </p>
        <Heading className={styles.title}>
          <Link href={target} className={styles.link}>
            {item.title.replace(/^looking for\s+/i, "").replace(/^./, (letter) => letter.toUpperCase())}
          </Link>
        </Heading>
        <p className={styles.description}>{item.description}</p>
        <div className={styles.requestFoot}>
          {item.sample ? <Badge tone="example">Example</Badge> : <Badge icon={categoryIcon(item.category)}>Request</Badge>}
          <span className={styles.cta} aria-hidden="true">
            {item.mine ? "View" : "I can help"}
            <Icon name="arrow" size="sm" />
          </span>
        </div>
      </article>
    );
  }

  return (
    <article className={cx(styles.card, featured && styles.featured, className)}>
      <div className={styles.photo}>
        <Photo src={item.photos[0]} alt="" ratio="4/5" priority={priority} fallbackIcon={categoryIcon(item.category)} className={styles.fill} />
        {item.sample || reserved ? (
          <span className={styles.badges}>
            {item.sample ? <Badge tone="example">Example</Badge> : null}
            {reserved ? <Badge tone="warning">Reserved</Badge> : null}
          </span>
        ) : null}
      </div>
      <div className={styles.body}>
        <p className={styles.giver}>
          <Avatar name={item.name} size="sm" tone={item.mine ? "primary" : "neutral"} />
          <span className={styles.giverText}>{giverLine(item)}</span>
        </p>
        <Heading className={styles.title}>
          <Link href={target} className={styles.link}>
            {item.title}
          </Link>
        </Heading>
        {featured ? <p className={styles.description}>{item.description}</p> : null}
        {item.condition && item.condition !== "Not applicable" ? <p className={styles.meta}>{item.condition}</p> : null}
      </div>
    </article>
  );
}
