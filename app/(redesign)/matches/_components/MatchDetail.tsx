"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Avatar } from "@/components/ayllo/Avatar";
import { Badge } from "@/components/ayllo/Badge";
import { Button } from "@/components/ayllo/Button";
import { Notice } from "@/components/ayllo/Card";
import { Chip } from "@/components/ayllo/Chip";
import { Dialog } from "@/components/ayllo/Dialog";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { Icon } from "@/components/ayllo/Icon";
import { PhotoGallery } from "@/components/ayllo/PhotoGallery";
import { StatusLine, statusProps } from "@/components/ayllo/StatusLine";
import { useToast } from "@/components/ayllo/Toast";
import { toApiError } from "@/lib/client/api";
import { categoryIcon } from "@/lib/client/categories";
import { giverLine, needItem, relativeTime, summarizeMatch } from "@/lib/client/format";
import { useSession } from "@/lib/client/hooks";
import { callSentence, statusForCall } from "@/lib/client/status";

import { ItemActions } from "../../item/_components/ItemActions";
import { NextStep } from "@/components/ayllo/NextStep";
import { ItemFacts } from "../../item/_components/ItemFacts";
import { SafetyMenu } from "../../item/_components/SafetyMenu";
import styles from "./MatchDetail.module.css";
import { SimulatedCall } from "./SimulatedCall";
import { useInbox, type InboxEntry } from "./useInbox";

export interface MatchDetailProps {
  /** The match to show. Undefined: the first of the inbox (desktop default selection). */
  id?: string;
  /** 1 on /matches/[id], where the item title is the page's h1. 2 inside the /matches split view. */
  headingLevel?: 1 | 2;
  /** Clear the "New" mark when shown. Off for the default selection on a phone, where it is hidden. */
  markAsRead?: boolean;
}

/** One match in full: photos, why it fits, where, the status line, the next step, calls, and the quiet actions. */
export function MatchDetail({ id, headingLevel = 1, markAsRead = true }: MatchDetailProps) {
  const inbox = useInbox();
  const entry = id ? inbox.entries.find((candidate) => candidate.match.id === id) : inbox.entries[0];
  const matchId = entry?.match.id;
  const unread = entry ? !entry.match.read : false;
  const { markRead } = inbox;

  useEffect(() => {
    if (markAsRead && matchId && unread) void markRead(matchId);
  }, [markAsRead, matchId, unread, markRead]);

  if (!entry) {
    if (inbox.loading) return null;
    return (
      <EmptyState
        icon="box"
        title="This match is no longer here"
        description="It was removed from your inbox, or the item left the board. Ayllo keeps watching for you."
        actions={
          <Button href={routes.matches} variant="primary" iconStart="back">
            Back to matches
          </Button>
        }
      />
    );
  }

  return <Detail key={entry.match.id} entry={entry} headingLevel={headingLevel} callsOn={inbox.callsOn} dismiss={inbox.dismiss} />;
}

function Detail({ entry, headingLevel, callsOn, dismiss }: { entry: InboxEntry; headingLevel: 1 | 2; callsOn: boolean; dismiss: (id: string) => Promise<void> }) {
  const router = useRouter();
  const toast = useToast();
  const { user, signedIn } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);

  const { match, request, status, job } = entry;
  const item = match.item;
  const summary = summarizeMatch(match);
  const wanted = needItem(match.needTitle);
  const distance = summary.distance === "same neighborhood" ? "your neighborhood" : summary.distance;
  const Heading = ("h" + headingLevel) as "h1" | "h2";
  const capitalize = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);

  async function notForMe() {
    setRemoving(true);
    // Leave the page first, so it never flashes "no longer here" while the match is removed.
    router.push(routes.matches);
    try {
      await dismiss(match.id);
      toast.success("Removed. Ayllo keeps watching for your " + (wanted || "request") + ".");
    } catch (cause) {
      toast.error(toApiError(cause).message);
    }
  }

  return (
    <article className={styles.detail}>
      <Link href={routes.matches} className={styles.back}>
        <Icon name="back" size="sm" />
        <span>Matches</span>
      </Link>

      <div className={styles.hero}>
        <div className={styles.media}>
          <PhotoGallery photos={item.photos} title={item.title} fallbackIcon={categoryIcon(item.category)} overlay={item.sample ? <Badge tone="example">Example</Badge> : undefined} />
        </div>

        <div className={styles.head}>
          <div className={styles.topRow}>
            <p className={styles.giver}>
              <Avatar name={item.name} size="sm" />
              <span>{giverLine(item)}</span>
            </p>
            {item.sample ? null : <SafetyMenu item={item} afterBlock={routes.matches} returnTo={routes.match(match.id)} />}
          </div>

          <Heading className={styles.title}>{item.title}</Heading>

          {wanted ? (
            <p className={styles.asked}>
              <Icon name="search" size="sm" />
              <span>
                You asked for <strong>{wanted}</strong>
              </span>
            </p>
          ) : null}

          <div className={styles.fits}>
            <p className={styles.fitsLabel}>Fits because</p>
            <ul className={styles.chips}>
              {summary.reasons.map((reason) => (
                <li key={reason}>
                  <Chip value={reason} tone="primary" icon="check" />
                </li>
              ))}
            </ul>
          </div>

          <p className={styles.where}>
            <Icon name="pin" size="sm" />
            <span>
              {summary.distance === "same neighborhood" ? "In your neighborhood" : summary.distance ? capitalize(summary.distance) + " from you" : item.area}
            </span>
          </p>
          <p className={styles.found}>Found for you {relativeTime(match.createdAt)}</p>
        </div>
      </div>

      <section className={styles.next} aria-label="Where this stands">
        <StatusLine {...statusProps(status)} />
        <NextStep status={status} role="recipient" />
        <ItemActions item={item} request={request} signedIn={user === undefined ? undefined : signedIn} needId={match.needId} />
      </section>

      {callsOn && job ? (
        <Notice tone="info" icon="phone" role="status" title={callSentence(job)}>
          {statusForCall(job).label}.
        </Notice>
      ) : (
        <SimulatedCall match={match} userName={user?.name ?? ""} />
      )}

      <section className={styles.about} aria-labelledby="about-item">
        <h3 id="about-item" className={styles.sectionTitle}>
          About this item
        </h3>
        <ItemFacts item={item} distance={distance} />
        <Link href={routes.item(item.id)} className={styles.itemLink}>
          Open the item page
          <Icon name="chevronRight" size="sm" />
        </Link>
      </section>

      <div className={styles.quiet}>
        <Button variant="quiet" size="sm" iconStart="close" onClick={() => setConfirming(true)}>
          Not for me
        </Button>
      </div>

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        dismissible={!removing}
        title="Not for you?"
        description={"This match leaves your inbox. Ayllo keeps watching new posts for your " + (wanted || "request") + "."}
        actions={
          <>
            <Button variant="quiet" onClick={() => setConfirming(false)} disabled={removing}>
              Keep it
            </Button>
            <Button variant="primary" onClick={notForMe} loading={removing}>
              Remove this match
            </Button>
          </>
        }
      />
    </article>
  );
}
