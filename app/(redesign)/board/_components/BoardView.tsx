"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { Field } from "@/components/ayllo/Field";
import { Input, Select } from "@/components/ayllo/Input";
import { ItemCard } from "@/components/ayllo/ItemCard";
import { PageHeader } from "@/components/ayllo/Page";
import { ItemCardSkeleton, SkeletonGroup } from "@/components/ayllo/Skeleton";
import { TabPanel, Tabs } from "@/components/ayllo/Tabs";
import { cx } from "@/components/ayllo/cx";
import { categories, categoryLabel } from "@/lib/client/categories";
import { exampleItems, exampleRequests } from "@/lib/client/examples";
import { useListings, useSession } from "@/lib/client/hooks";
import type { Listing, ListingKind } from "@/lib/client/types";

import styles from "../page.module.css";

type TabId = "items" | "asking";
type SortId = "new" | "az";

const TITLE = "Browse";
const DESCRIPTION = "Find something you need, or help a neighbor. Ask the giver about an item you like; it is reserved only when they accept. Can't find it? Request an item.";
const FOOD_LINE = "Sealed, unexpired food only. Check the label for allergens.";
const ID_BASE = "board";
const NONE: Listing[] = [];

interface Filters {
  tab: TabId;
  q: string;
  area: string;
  category: string;
  sort: SortId;
}

function readFilters(params: URLSearchParams): Filters {
  const category = params.get("category") ?? "";
  return {
    tab: params.get("tab") === "asking" ? "asking" : "items",
    q: params.get("q") ?? "",
    area: params.get("area") ?? "",
    category: categories.some((entry) => entry.id === category) ? category : "",
    sort: params.get("sort") === "az" ? "az" : "new",
  };
}

const DEFAULTS: Filters = { tab: "items", q: "", area: "", category: "", sort: "new" };

function sameText(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function applyFilters(pool: Listing[], filters: Filters): Listing[] {
  const needle = filters.q.trim().toLowerCase();
  const kept = pool.filter((item) => {
    if (filters.area && !sameText(item.area, filters.area)) return false;
    if (filters.category && item.category !== filters.category) return false;
    if (!needle) return true;
    return [item.title, item.description, categoryLabel(item.category), item.area].join(" ").toLowerCase().includes(needle);
  });
  return kept.sort((a, b) => (filters.sort === "az" ? a.title.localeCompare(b.title, "en", { sensitivity: "base" }) : b.createdAt - a.createdAt));
}

/** The real listings of one kind, or the examples of that kind when the board has none, so a demo is never empty. */
function poolFor(listings: Listing[], kind: ListingKind): Listing[] {
  const real = listings.filter((listing) => listing.kind === kind);
  if (real.length) return real;
  return kind === "offer" ? exampleItems : exampleRequests;
}

/** Same footprint as the loaded page: header, filters and a grid of 8 cards. */
export function BoardSkeleton() {
  return (
    <>
      <PageHeader title={TITLE} description={DESCRIPTION} />
      <GridSkeleton />
    </>
  );
}

function GridSkeleton() {
  return (
    <SkeletonGroup label="Loading the board" className={styles.grid}>
      {Array.from({ length: 8 }, (_, index) => (
        <ItemCardSkeleton key={index} />
      ))}
    </SkeletonGroup>
  );
}

export function BoardView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname() ?? routes.board;
  const filters = readFilters(new URLSearchParams(params?.toString() ?? ""));
  const { data, loading, error, refresh } = useListings();
  const { user } = useSession();

  // The search box answers at once; the URL follows a moment later so the board stays shareable.
  const [search, setSearch] = useState(filters.q);
  const pushedQuery = useRef(filters.q);
  useEffect(() => {
    // Only follow the URL when it changed from outside (back button, a shared link), never mid-typing.
    if (filters.q !== pushedQuery.current) {
      pushedQuery.current = filters.q;
      setSearch(filters.q);
    }
  }, [filters.q]);

  function update(change: Partial<Filters>) {
    if (change.q !== undefined) pushedQuery.current = change.q;
    const next = new URLSearchParams(params?.toString() ?? "");
    for (const [key, value] of Object.entries(change) as [keyof Filters, string][]) {
      if (!value || value === DEFAULTS[key]) next.delete(key);
      else next.set(key, value);
    }
    const query = next.toString();
    router.replace(pathname + (query ? "?" + query : ""), { scroll: false });
  }

  useEffect(() => {
    if (search === filters.q) return;
    const timer = window.setTimeout(() => update({ q: search }), 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const live: Filters = { ...filters, q: search };
  const listings = data ?? NONE;
  const offers = useMemo(() => poolFor(listings, "offer"), [listings]);
  const requests = useMemo(() => poolFor(listings, "request"), [listings]);
  const pool = live.tab === "items" ? offers : requests;

  const shownOffers = applyFilters(offers, live);
  const shownRequests = applyFilters(requests, live);
  const shown = live.tab === "items" ? shownOffers : shownRequests;

  const areas = useMemo(() => {
    const found = new Map<string, string>();
    for (const item of pool) if (item.area) found.set(item.area.toLowerCase(), item.area);
    if (filters.area && !found.has(filters.area.toLowerCase())) found.set(filters.area.toLowerCase(), filters.area);
    return [...found.values()].sort((a, b) => a.localeCompare(b));
  }, [pool, filters.area]);

  const filtered = !!(live.q.trim() || live.area || live.category);
  const askHref = routes.ask + (live.q.trim() ? "?item=" + encodeURIComponent(live.q.trim()) : "");

  function clearFilters() {
    setSearch("");
    update({ q: "", area: "", category: "" });
  }

  const tabs = [
    { id: "items" as const, label: "Items to pick up", count: data ? shownOffers.length : undefined, countLabel: " items" },
    { id: "asking" as const, label: "Neighbors asking", count: data ? shownRequests.length : undefined, countLabel: " requests" },
  ];

  let body;
  if (!data && error) {
    body = (
      <EmptyState
        tone="error"
        title="The board didn't load"
        description={error.message}
        actions={
          <Button variant="primary" iconStart="refresh" onClick={() => void refresh()}>
            Try again
          </Button>
        }
      />
    );
  } else if (!data || loading) {
    body = <GridSkeleton />;
  } else if (!shown.length) {
    body = (
      <EmptyState
        icon="search"
        title="Can't find it?"
        description="Ask once and Ayllo will watch for it."
        actions={
          <>
            <Button href={askHref} variant="primary" iconStart="mic">
              Ask for it
            </Button>
            {filtered ? (
              <Button variant="quiet" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null}
          </>
        }
      />
    );
  } else if (live.tab === "items") {
    body = (
      <ul className={styles.grid}>
        {shown.map((item, index) => {
          const featured = index % 7 === 0 && shown.length > 2;
          return (
            <li key={item.id} className={cx(styles.cell, featured && styles.featuredCell)}>
              <ItemCard item={item} featured={featured} priority={index < 2} headingLevel={2} className={styles.card} />
              {item.category === "food" ? <p className={styles.foodLine}>{FOOD_LINE}</p> : null}
            </li>
          );
        })}
      </ul>
    );
  } else {
    body = (
      <ul className={styles.requestGrid}>
        {shown.map((item) => (
          <li key={item.id} className={styles.requestCell}>
            <ItemCard item={item} headingLevel={2} className={styles.card} />
            {item.mine ? null : (
              <Button href={routes.give} variant="quiet" size="sm" iconStart="gift" className={styles.haveThis}>
                I have this
              </Button>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <PageHeader title={TITLE} description={DESCRIPTION} />

      <div className={styles.toolbar}>
        <Tabs label="Board" idBase={ID_BASE} tabs={tabs} value={live.tab} onChange={(tab) => update({ tab })} className={styles.tabs} />

        <form className={styles.filters} role="search" onSubmit={(event) => event.preventDefault()}>
          <Field label="Search the board" hideLabel className={styles.search}>
            <Input
              type="search"
              iconStart="search"
              placeholder={live.tab === "items" ? "Search: textbook, calculator, winter coat" : "Search what neighbors need"}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              enterKeyHint="search"
            />
          </Field>
          <Field label="Neighborhood" hideLabel className={styles.filter}>
            <Select iconStart="pin" value={live.area} onChange={(event) => update({ area: event.target.value })}>
              <option value="">All neighborhoods</option>
              {areas.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Category" hideLabel className={styles.filter}>
            <Select iconStart="grid" value={live.category} onChange={(event) => update({ category: event.target.value })}>
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Sort" hideLabel className={styles.filter}>
            <Select iconStart="sort" value={live.sort} onChange={(event) => update({ sort: event.target.value as SortId })}>
              <option value="new">Newest</option>
              <option value="az">A to Z</option>
            </Select>
          </Field>
        </form>
      </div>

      <TabPanel idBase={ID_BASE} id={live.tab} active className={styles.panel}>
        {data && pool[0]?.sample ? (
          <p className={styles.note}>
            {live.tab === "items" ? "Examples of what neighbors give, until real items are posted." : "Examples of what neighbors ask for, until real requests are posted."}
            {user ? null : " Sign in to post your own."}
          </p>
        ) : null}
        {body}
      </TabPanel>
    </>
  );
}
