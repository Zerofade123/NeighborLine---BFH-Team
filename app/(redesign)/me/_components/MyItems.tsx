"use client";
/* /me: My items. One card per item I give, newest first, given items grouped at the bottom. */
import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { Card } from "@/components/ayllo/Card";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { Section } from "@/components/ayllo/Page";
import { Photo } from "@/components/ayllo/Photo";
import { StatusLine } from "@/components/ayllo/StatusLine";
import { NextStep } from "@/components/ayllo/NextStep";
import { categoryIcon } from "@/lib/client/categories";
import { relativeTime } from "@/lib/client/format";
import { useMine } from "@/lib/client/hooks";
import { statusForListing } from "@/lib/client/status";
import type { Listing, RequestView } from "@/lib/client/types";

import styles from "../page.module.css";
import { ListSkeleton, LoadError, MeFrame } from "./MeFrame";
import shared from "./me.module.css";
import { compactStatus, meItemHref, myOffers, waitingRequests } from "./shared";

export function MyItems() {
  const { data, loading, error, refresh } = useMine();
  const offers = myOffers(data);
  const active = offers.filter((listing) => listing.status !== "given");
  const given = offers.filter((listing) => listing.status === "given");
  const incoming = data?.incoming ?? [];
  const empty = !!data && offers.length === 0;

  const giveButton = (
    <Button variant="primary" href={routes.give} iconStart="plus">
      Give an item
    </Button>
  );

  return (
    <MeFrame actions={empty ? undefined : giveButton}>
      <h2 className="ayllo-sr-only">My items</h2>
      {loading && !data ? (
        <ListSkeleton />
      ) : error && !data ? (
        <LoadError error={error} onRetry={() => void refresh()} next={routes.me} />
      ) : empty ? (
        <EmptyState
          icon="gift"
          title="You haven't given anything yet"
          description="Post one item. Ayllo shows it to neighbors who asked for it."
          actions={giveButton}
        />
      ) : (
        <div className={shared.stack}>
          {active.length ? (
            <ul className={shared.list}>
              {active.map((listing) => (
                <li key={listing.id}>
                  <ItemRow listing={listing} incoming={incoming} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              compact
              icon="gift"
              headingLevel={3}
              title="Nothing on the board right now"
              description="Everything you posted has been given. Thank you. Post another item when you have one."
            />
          )}
          {given.length ? (
            <Section title="Given" description="These items found a neighbor." headingLevel={2}>
              <ul className={shared.list}>
                {given.map((listing) => (
                  <li key={listing.id}>
                    <ItemRow listing={listing} incoming={incoming} />
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>
      )}
    </MeFrame>
  );
}

function ItemRow({ listing, incoming }: { listing: Listing; incoming: RequestView[] }) {
  const forIt = incoming.filter((request) => request.listingId === listing.id);
  const waiting = waitingRequests(forIt).length;
  const status = statusForListing(listing, forIt);
  return (
    <Card href={meItemHref(listing.id)} padding="md" className={listing.status === "given" ? styles.givenCard : undefined}>
      <span className={styles.row}>
        <Photo src={listing.photos[0]} alt="" ratio="1/1" fallbackIcon={categoryIcon(listing.category)} className={styles.thumb} sizes="96px" />
        <span className={styles.body}>
          <span className={styles.title}>{listing.title}</span>
          <StatusLine variant="compact" {...compactStatus(status)} />
          <NextStep status={status} role="giver" />
          <span className={styles.meta}>
            {waiting ? <span className={styles.waiting}>{waiting === 1 ? "1 neighbor asked" : waiting + " neighbors asked"}</span> : null}
            <span>Posted {relativeTime(listing.createdAt)}</span>
          </span>
        </span>
      </span>
    </Card>
  );
}
