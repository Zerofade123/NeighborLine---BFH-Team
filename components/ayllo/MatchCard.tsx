import Link from "next/link";
import type { ReactNode } from "react";

import { categoryIcon } from "@/lib/client/categories";
import { firstName, summarizeMatch } from "@/lib/client/format";
import { statusForMatch, type StatusInfo } from "@/lib/client/status";
import type { Match } from "@/lib/client/types";

import { Badge } from "./Badge";
import { Icon } from "./Icon";
import styles from "./MatchCard.module.css";
import { Photo } from "./Photo";
import { StatusLine } from "./StatusLine";
import { cx } from "./cx";

export interface MatchCardProps {
  match: Match;
  /** Where the card leads. Defaults to /matches/<id>. */
  href?: string;
  /** Status to show. Defaults to statusForMatch(match); pass statusForMatch(match, request) when the person already asked. */
  status?: StatusInfo;
  /** Marks the match open in the detail pane (desktop split view). */
  selected?: boolean;
  /** Exact distance text when the page knows it ("0.8 mi"). Otherwise the server's rounded distance is used. */
  distance?: string;
  /** A call in progress: "Ayllo is calling you about the grey chair". */
  callNote?: string;
  /** Slide in when it appears (a match that just arrived, the landing demo). */
  animateIn?: boolean;
  /** Buttons under the card content, outside the link (e.g. "Not for me"). */
  actions?: ReactNode;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

/**
 * One match in the inbox: photo, title, why it fits, where it is, who gives it, and its status.
 * An unread match carries the marigold "New" badge.
 */
export function MatchCard({ match, href, status, selected = false, distance, callNote, animateIn = false, actions, headingLevel = 3, className }: MatchCardProps) {
  const Heading = ("h" + headingLevel) as "h2" | "h3" | "h4";
  const summary = summarizeMatch(match);
  const info = status ?? statusForMatch(match);
  const where = [summary.area, distance ?? (summary.distance === "same neighborhood" ? "your neighborhood" : summary.distance)].filter(Boolean).join(" · ");
  return (
    <article className={cx(styles.card, selected && styles.selected, !match.read && styles.unread, animateIn && styles.animateIn, className)}>
      <div className={styles.photo}>
        <Photo src={match.item.photos[0]} alt="" ratio="4/5" fallbackIcon={categoryIcon(match.item.category)} />
      </div>
      <div className={styles.body}>
        <div className={styles.top}>
          {match.read ? null : <Badge tone="accent">New</Badge>}
          {match.item.sample ? <Badge tone="example">Example</Badge> : null}
          <span className={styles.giver}>From {firstName(match.item.name)}</span>
        </div>
        <Heading className={styles.title}>
          <Link href={href ?? "/matches/" + encodeURIComponent(match.id)} className={styles.link} aria-current={selected ? "true" : undefined}>
            {match.item.title}
          </Link>
        </Heading>
        <p className={styles.fits}>
          <span className={styles.fitsLabel}>Fits because:</span> {summary.reasons.slice(0, 2).join(", ")}
        </p>
        <p className={styles.where}>
          <Icon name="pin" size="sm" />
          <span>{where}</span>
        </p>
        {callNote ? (
          <p className={styles.call} role="status">
            <Icon name="phone" size="sm" />
            <span>{callNote}</span>
          </p>
        ) : null}
        <StatusLine variant="compact" step={info.step} stopped={info.stopped} className={styles.status} />
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </article>
  );
}
