"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { CountBadge } from "./Badge";
import styles from "./SubNav.module.css";
import { cx } from "./cx";

export interface SubNavItem {
  href: string;
  label: string;
  /** A small count after the label, e.g. open requests. Hidden when 0 or undefined. */
  count?: number;
  /** What the count means, for screen readers: "2 requests waiting". */
  countLabel?: string;
  /** Match the path exactly instead of by prefix. Use for the section's root ("/me"). */
  exact?: boolean;
}

export interface SubNavProps {
  /** Accessible name of the navigation: "My activity". */
  label: string;
  items: readonly SubNavItem[];
  /** Override the current path (gallery, tests). Defaults to the real one. */
  pathname?: string;
  className?: string;
}

/**
 * Link tabs between the pages of one section. Unlike Tabs, each entry is a real page with its own URL.
 * It scrolls sideways on small screens instead of wrapping.
 */
export function SubNav({ label, items, pathname, className }: SubNavProps) {
  const real = usePathname();
  const path = pathname ?? real ?? "";
  return (
    <nav aria-label={label} className={cx(styles.nav, className)}>
      <ul className={styles.list}>
        {items.map((item) => {
          const current = item.exact ? path === item.href : path === item.href || path.startsWith(item.href + "/");
          return (
            <li key={item.href}>
              <Link href={item.href} className={cx(styles.link, current && styles.current)} aria-current={current ? "page" : undefined}>
                <span>{item.label}</span>
                {item.count ? <CountBadge count={item.count} label={item.countLabel ?? item.count + " in " + item.label} /> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The routes of "Me". P5 owns /me and /me/needs, P6 owns /me/settings. Change them here only. */
export const meRoutes = {
  items: "/me",
  needs: "/me/needs",
  settings: "/me/settings",
} as const;

export interface MeNavProps {
  /** Requests waiting for an answer on my items. */
  waitingRequests?: number;
  /** My open needs. */
  openNeeds?: number;
  pathname?: string;
  className?: string;
}

/**
 * The navigation shared by every page under /me: My items, My needs, Settings.
 * Render it right under the PageHeader of each of those pages. Do not add a layout file in /me:
 * the pages of P5 and P6 each render <MeNav /> themselves so the two packages never share a file.
 */
export function MeNav({ waitingRequests, openNeeds, pathname, className }: MeNavProps) {
  return (
    <SubNav
      label="My activity"
      pathname={pathname}
      className={className}
      items={[
        { href: meRoutes.items, label: "Giving", exact: true, count: waitingRequests, countLabel: waitingRequests + (waitingRequests === 1 ? " request waiting" : " requests waiting") },
        { href: meRoutes.needs, label: "Requesting", count: openNeeds, countLabel: openNeeds + (openNeeds === 1 ? " open need" : " open needs") },
        { href: meRoutes.settings, label: "Settings" },
      ]}
    />
  );
}
