"use client";

import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { ItemCard } from "@/components/ayllo/ItemCard";
import { StatusLine } from "@/components/ayllo/StatusLine";
import { categoryIcon } from "@/lib/client/categories";
import { exampleItems } from "@/lib/client/examples";
import { needItem } from "@/lib/client/format";
import { useListings, useMine, useSession } from "@/lib/client/hooks";
import { statusForNeed } from "@/lib/client/status";
import type { Listing, Need } from "@/lib/client/types";

import { Icon } from "@/components/ayllo/Icon";
import styles from "./Inbox.module.css";

/** A few board items close to the person: same category as a need first, then same area. Examples when the board is empty. */
function nearItems(listings: Listing[] | undefined, needs: Need[], area: string): Listing[] {
  const offers = (listings ?? []).filter((listing) => listing.kind === "offer" && !listing.mine && listing.status === "available");
  if (!offers.length) return exampleItems.slice(0, 4);
  const categories = new Set(needs.map((need) => need.category));
  const rank = (listing: Listing) => (categories.has(listing.category) ? 0 : 2) + (area && listing.area.toLowerCase() === area.toLowerCase() ? 0 : 1);
  return [...offers].sort((a, b) => rank(a) - rank(b) || b.createdAt - a.createdAt).slice(0, 4);
}

/** The inbox with nothing in it: never a blank box. What the person asked for, and what is on the board nearby. */
export function EmptyMatches() {
  const { user } = useSession();
  const mine = useMine();
  const listings = useListings();
  const needs = (mine.data?.needs ?? []).filter((need) => need.status === "open");
  const near = nearItems(listings.data, needs, user?.area ?? "");

  const nearby = (
    <section className={styles.emptyBlock} aria-labelledby="near-title">
      <h3 id="near-title" className={styles.emptyTitle}>
        {needs.length ? "Close to what you asked for" : "On the board near you"}
      </h3>
      <ul className={styles.nearGrid}>
        {near.map((item) => (
          <li key={item.id}>
            <ItemCard item={item} headingLevel={4} />
          </li>
        ))}
      </ul>
    </section>
  );

  if (!needs.length) {
    return (
      <EmptyState
        icon="sparkle"
        title="Ask once and matches come to you"
        description="Tell Ayllo what you need. It checks every new post and brings what fits here, with the reason and the distance."
        actions={
          <>
            <Button href={routes.talk} variant="primary" iconStart="mic">
              Tell Ayllo what you need
            </Button>
            <Button href={routes.ask} variant="quiet">
              or type it
            </Button>
          </>
        }
      >
        {nearby}
      </EmptyState>
    );
  }

  return (
    <EmptyState
      icon="bell"
      title="Nothing matches yet"
      description="Ayllo is watching new posts for you."
      actions={
        <Button href={routes.ask} variant="secondary" iconStart="plus">
          Ask for something else
        </Button>
      }
    >
      <section className={styles.emptyBlock} aria-labelledby="asked-title">
        <h3 id="asked-title" className={styles.emptyTitle}>
          What you asked for
        </h3>
        <ul className={styles.needList}>
          {needs.map((need) => {
            const status = statusForNeed(need, { requests: mine.data?.requests });
            return (
              <li key={need.id} className={styles.need}>
                <span className={styles.needIcon} aria-hidden="true">
                  <Icon name={categoryIcon(need.category)} />
                </span>
                <div className={styles.needBody}>
                  <p className={styles.needTitle}>{capitalize(needItem(need.title))}</p>
                  <StatusLine variant="compact" step={status.step} stopped={status.stopped} label={status.label} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      {nearby}
    </EmptyState>
  );
}

function capitalize(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}
