"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { MatchCard } from "@/components/ayllo/MatchCard";
import { SignInGate } from "@/components/ayllo/SignInGate";
import { MatchCardSkeleton, Skeleton, SkeletonGroup } from "@/components/ayllo/Skeleton";
import { useToast } from "@/components/ayllo/Toast";
import { toApiError } from "@/lib/client/api";
import { areaLine, needItem, plural } from "@/lib/client/format";
import { useSession } from "@/lib/client/hooks";
import { callInProgress, callSentence } from "@/lib/client/status";
import { cx } from "@/components/ayllo/cx";

import { EmptyMatches } from "./EmptyMatches";
import styles from "./Inbox.module.css";
import { useInbox, useIsDesktop } from "./useInbox";

/**
 * The Matches inbox frame, shared by /matches and /matches/[id] so the list stays put while the detail changes.
 * From 1024 px: list on the left, the selected match on the right. On a phone: the list, or the detail alone.
 */
export function InboxLayout({ children }: { children: ReactNode }) {
  return (
    <SignInGate
      title="Sign in to see your matches"
      description="Ask once. The items that fit come here, with the reason and the distance."
      icon="bell"
      fallback={<InboxSkeleton />}
    >
      <Inbox>{children}</Inbox>
    </SignInGate>
  );
}

function Inbox({ children }: { children: ReactNode }) {
  const params = useParams<{ id?: string }>();
  const selectedId = params?.id ? decodeURIComponent(params.id) : undefined;
  const desktop = useIsDesktop();
  const toast = useToast();
  const { user } = useSession();
  const inbox = useInbox();
  const [checking, setChecking] = useState(false);

  // The latest ids, read after "Check again" to count what is new.
  const ids = useRef<string[]>([]);
  useEffect(() => {
    ids.current = inbox.matches.map((match) => match.id);
  }, [inbox.matches]);

  async function checkAgain() {
    const before = new Set(ids.current);
    setChecking(true);
    try {
      await inbox.checkAgain();
      await new Promise((resolve) => window.setTimeout(resolve, 0));
      const fresh = ids.current.filter((id) => !before.has(id)).length;
      toast.success(fresh ? plural(fresh, "new match", "new matches") : "Checked. Nothing new yet.");
    } catch (cause) {
      toast.error(toApiError(cause).message);
    } finally {
      setChecking(false);
    }
  }

  const header = (
    <header className={styles.header}>
      <div className={styles.titles}>
        {selectedId ? <h2 className={styles.title}>Matches</h2> : <h1 className={styles.title}>Matches</h1>}
        <p className={styles.description}>
          {inbox.unread ? <strong className={styles.unread}>{plural(inbox.unread, "new match", "new matches")}</strong> : null}
          {inbox.unread ? " · " : null}
          {areaLine(user) || "Items that fit what you asked for"}
        </p>
      </div>
      <div className={styles.actions}>
        <Button variant="quiet" size="sm" iconStart="refresh" onClick={checkAgain} loading={checking} disabled={inbox.loading}>
          Check again
        </Button>
        <Button href={routes.ask} variant="primary" size="sm" iconStart="plus">
          Ask for something
        </Button>
      </div>
      {inbox.validating && !inbox.loading && !checking ? (
        <p className={styles.validating} role="status">
          Checking for new matches
        </p>
      ) : null}
    </header>
  );

  if (inbox.loading) return <InboxSkeleton header={header} />;

  if (inbox.error && !inbox.matches.length) {
    return (
      <div className={styles.inbox}>
        {header}
        <EmptyState
          tone="error"
          title="We couldn't load your matches"
          description={inbox.error.message}
          actions={
            <Button variant="primary" iconStart="refresh" onClick={() => void inbox.refresh()}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  if (!inbox.entries.length) {
    if (selectedId) return <>{children}</>;
    return (
      <div className={styles.inbox}>
        {header}
        <EmptyMatches />
      </div>
    );
  }

  const shown = selectedId ?? (desktop ? inbox.entries[0]?.match.id : undefined);
  const watching = (inbox.mine.data?.needs ?? []).filter((need) => need.status === "open" && !inbox.matches.some((match) => match.needId === need.id));

  return (
    <div className={cx(styles.inbox, selectedId ? styles.hasSelection : styles.noSelection)}>
      <div className={styles.headerSlot}>{header}</div>
      <div className={styles.split}>
        <div className={styles.listColumn}>
          <ul className={styles.list} aria-label={plural(inbox.entries.length, "match", "matches")}>
            {inbox.entries.map(({ match, status, job }) => (
              <li key={match.id}>
                <MatchCard
                  match={match}
                  href={routes.match(match.id)}
                  status={status}
                  selected={match.id === shown}
                  callNote={job && callInProgress(job) ? callSentence(job) : undefined}
                  headingLevel={selectedId ? 3 : 2}
                />
              </li>
            ))}
          </ul>
          {watching.length ? (
            <div className={styles.watching}>
              <p className={styles.watchingTitle}>Still watching for</p>
              <p className={styles.watchingList}>{watching.map((need) => needItem(need.title)).join(", ")}</p>
              <Link href={routes.needs} className={styles.watchingLink}>
                See what I asked for
              </Link>
            </div>
          ) : null}
        </div>
        <div className={styles.detailColumn}>{children}</div>
      </div>
    </div>
  );
}

function InboxSkeleton({ header }: { header?: ReactNode }) {
  return (
    <div className={styles.inbox}>
      {header ?? (
        <div className={styles.header} aria-hidden="true">
          <Skeleton width="10ch" height="var(--space-5)" />
          <Skeleton width="24ch" />
        </div>
      )}
      <SkeletonGroup label="Loading matches" className={styles.split}>
        <div className={styles.list}>
          <MatchCardSkeleton />
          <MatchCardSkeleton />
          <MatchCardSkeleton />
        </div>
        <div className={styles.detailSkeleton} aria-hidden="true">
          <Skeleton variant="block" ratio="16 / 9" />
          <Skeleton width="70%" height="var(--space-5)" />
          <Skeleton width="45%" />
          <Skeleton variant="block" height="var(--space-12)" />
        </div>
      </SkeletonGroup>
    </div>
  );
}
