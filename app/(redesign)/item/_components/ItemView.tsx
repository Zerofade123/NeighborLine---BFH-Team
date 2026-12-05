"use client";

import Link from "next/link";

import { routes } from "@/components/ayllo/AppShell";
import { Avatar } from "@/components/ayllo/Avatar";
import { Badge } from "@/components/ayllo/Badge";
import { Button } from "@/components/ayllo/Button";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { Icon } from "@/components/ayllo/Icon";
import { PhotoGallery } from "@/components/ayllo/PhotoGallery";
import { Skeleton, SkeletonGroup } from "@/components/ayllo/Skeleton";
import { StatusLine, statusProps } from "@/components/ayllo/StatusLine";
import { categoryIcon } from "@/lib/client/categories";
import { findExample } from "@/lib/client/examples";
import { giverLine, relativeTime } from "@/lib/client/format";
import { useListings, useMatches, useMine, useSession } from "@/lib/client/hooks";
import { statusForPublicListing, statusForRequest } from "@/lib/client/status";
import type { Listing } from "@/lib/client/types";

import { ItemActions } from "./ItemActions";
import { NextStep } from "@/components/ayllo/NextStep";
import { ItemFacts } from "./ItemFacts";
import { requestFor } from "./requestFor";
import { SafetyMenu } from "./SafetyMenu";
import styles from "./ItemView.module.css";

/** /item/[id]: a public page. The board first, then the examples, then the person's own items and matches. */
export function ItemView({ id }: { id: string }) {
  const { user, signedIn } = useSession();
  const listings = useListings();
  const mine = useMine();
  const { matches } = useMatches();

  const item: Listing | undefined =
    listings.data?.find((entry) => entry.id === id) ??
    findExample(id) ??
    mine.data?.listings.find((entry) => entry.id === id) ??
    matches.find((match) => match.item.id === id)?.item;

  if (!item) {
    const waiting = user === undefined || (listings.loading && !listings.data) || (signedIn && mine.loading && !mine.data);
    if (waiting) return <ItemSkeleton />;
    if (listings.error && !listings.data) {
      return (
        <EmptyState
          tone="error"
          title="We couldn't load this item"
          description={listings.error.message}
          actions={
            <Button variant="primary" iconStart="refresh" onClick={() => void listings.refresh()}>
              Try again
            </Button>
          }
        />
      );
    }
    return (
      <EmptyState
        icon="box"
        title="This item is no longer available"
        description="It may have been given or taken off the board. Ask once and Ayllo will watch for one like it."
        actions={
          <>
            <Button href={routes.ask} variant="primary">
              Ask for one like it
            </Button>
            <Button href={routes.board} variant="secondary">
              Browse the board
            </Button>
          </>
        }
      />
    );
  }

  const request = item.mine ? null : requestFor(mine.data?.requests, item.id);
  const live = request && request.state !== "withdrawn" ? request : null;
  const status = live ? statusForRequest(live) : statusForPublicListing(item);
  const isRequest = item.kind === "request";
  const showMenu = signedIn && !item.mine && !item.sample;

  return (
    <article className={styles.page}>
      <Link href={routes.board} className={styles.back}>
        <Icon name="back" size="sm" />
        <span>Board</span>
      </Link>

      <div className={styles.layout}>
        <div className={styles.media}>
          <PhotoGallery
            photos={item.photos}
            title={item.title}
            fallbackIcon={categoryIcon(item.category)}
            overlay={item.sample ? <Badge tone="example">Example</Badge> : undefined}
          />
        </div>

        <div className={styles.info}>
          <div className={styles.topRow}>
            <p className={styles.giver}>
              <Avatar name={item.name} size="sm" />
              <span>{isRequest ? (item.mine ? "Asked by you" : "Asked by " + giverLine(item).replace(/^From /, "")) : giverLine(item)}</span>
            </p>
            {showMenu ? <SafetyMenu item={item} afterBlock={routes.board} returnTo={routes.item(item.id)} /> : null}
          </div>

          <h1 className={styles.title}>{item.title}</h1>
          <p className={styles.meta}>
            {item.sample ? "Example post" : "Posted " + relativeTime(item.createdAt)}
          </p>

          {isRequest ? null : <StatusLine {...statusProps(status)} className={styles.status} />}
          {!isRequest && !item.sample && !item.mine && (live || item.status === "available") ? <NextStep status={status} role="recipient" /> : null}

          {isRequest ? (
            item.mine || item.sample ? (
              <ItemActions item={item} signedIn={user === undefined ? undefined : signedIn} />
            ) : (
              <div className={styles.requestActions}>
                <Button href={routes.give} variant="primary" size="lg" iconStart="gift">
                  I have this
                </Button>
                <p className={styles.note}>Post it with a photo. Ayllo shows it to the neighbor who asked.</p>
              </div>
            )
          ) : (
            <ItemActions item={item} request={request} signedIn={user === undefined ? undefined : signedIn} />
          )}

          <ItemFacts item={item} />
        </div>
      </div>
    </article>
  );
}

function ItemSkeleton() {
  return (
    <SkeletonGroup label="Loading the item" className={styles.layout}>
      <div className={styles.media}>
        <Skeleton variant="block" ratio="4 / 5" />
      </div>
      <div className={styles.info}>
        <Skeleton width="40%" />
        <Skeleton width="85%" height="var(--space-5)" />
        <Skeleton width="30%" />
        <Skeleton variant="block" height="var(--space-8)" />
        <Skeleton variant="block" height="var(--space-6)" width="50%" />
        <Skeleton width="90%" />
        <Skeleton width="75%" />
      </div>
    </SkeletonGroup>
  );
}
