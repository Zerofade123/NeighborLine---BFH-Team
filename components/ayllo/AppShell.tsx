"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { areaLine, firstName } from "@/lib/client/format";
import { signOutAndReset, useMatches, useSession } from "@/lib/client/hooks";
import { loginHref } from "@/lib/client/session";
import type { SessionUser } from "@/lib/client/types";

import styles from "./AppShell.module.css";
import { Avatar } from "./Avatar";
import { CountBadge } from "./Badge";
import { Button } from "./Button";
import { Sheet } from "./Dialog";
import { Icon, type IconName } from "./Icon";
import { Logo } from "./Logo";
import { Menu, type MenuItem } from "./Menu";
import { Skeleton } from "./Skeleton";
import { useToast } from "./Toast";
import { cx } from "./cx";

/** Every route of the redesign, in one place. Use these instead of typing paths. */
export const routes = {
  home: "/",
  login: "/login",
  matches: "/matches",
  match: (id: string) => "/matches/" + encodeURIComponent(id),
  board: "/board",
  item: (id: string) => "/item/" + encodeURIComponent(id),
  give: "/give",
  ask: "/ask",
  talk: "/ask/talk",
  me: "/me",
  needs: "/me/needs",
  settings: "/me/settings",
} as const;

/** Pages that take the whole screen on a phone: no tab bar, no footer. */
const FOCUS_ROUTES = [routes.talk];

function isCurrent(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + "/");
}

export interface AppShellViewProps {
  /** The signed-in person, null when signed out, undefined while the session loads. */
  user: SessionUser | null | undefined;
  /** Unread matches, shown as a badge on Matches. */
  unread: number;
  /** The current path, for active states. */
  pathname: string;
  onSignOut: () => void;
  /** Lay the shell out inside its parent instead of the viewport (component gallery). */
  contained?: boolean;
  children: ReactNode;
}

/**
 * The shell without its data: top navigation, mobile tab bar, the Give or Ask sheet, footer.
 * Pages never render this: the layout already wraps them in <AppShell>. The gallery uses it to show every variant.
 */
export function AppShellView({ user, unread, pathname, onSignOut, contained = false, children }: AppShellViewProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const signedIn = !!user;
  const loading = user === undefined;
  const focus = FOCUS_ROUTES.some((route) => isCurrent(pathname, route));
  const showTabbar = signedIn && !focus;
  const onLogin = isCurrent(pathname, routes.login);

  // Lets fixed elements outside the shell (toasts) sit above the tab bar. See base.css.
  useEffect(() => {
    if (contained) return;
    const root = document.documentElement;
    if (showTabbar) root.dataset.tabbar = "true";
    else delete root.dataset.tabbar;
    return () => {
      delete root.dataset.tabbar;
    };
  }, [showTabbar, contained]);

  const links: { href: string; label: string; icon: IconName; badge?: number }[] = signedIn
    ? [
        { href: routes.matches, label: "Matches", icon: "bell", badge: unread },
        { href: routes.board, label: "Board", icon: "grid" },
      ]
    : [{ href: routes.board, label: "Board", icon: "grid" }];

  const accountItems: MenuItem[] = [
    { id: "me", label: "My items", icon: "gift", href: routes.me },
    { id: "needs", label: "My needs", icon: "search", href: routes.needs },
    { id: "ask", label: "Ask for an item", icon: "mic", href: routes.ask },
    { id: "settings", label: "Settings", icon: "user", href: routes.settings },
    { id: "signout", label: "Sign out", icon: "logout", onSelect: onSignOut, separated: true },
  ];

  return (
    <div className={cx(styles.shell, contained && styles.contained, showTabbar && styles.withTabbar, focus && styles.focus)}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>

      <header className={styles.top}>
        <div className={styles.topInner}>
          <Logo href={signedIn ? routes.matches : routes.home} />

          <nav aria-label="Main" className={cx(styles.nav, signedIn && styles.navSignedIn)}>
            <ul className={styles.navList}>
              {links.map((link) => {
                const current = isCurrent(pathname, link.href);
                return (
                  <li key={link.href}>
                    <Link href={link.href} className={cx(styles.navLink, current && styles.current)} aria-current={current ? "page" : undefined}>
                      <span>{link.label}</span>
                      {link.badge ? <CountBadge count={link.badge} label={link.badge === 1 ? "unread match" : "unread matches"} /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className={styles.end}>
            {loading ? (
              <Skeleton variant="block" width="96px" height="var(--control-sm)" />
            ) : signedIn ? (
              <>
                <Button href={routes.give} variant="primary" size="sm" iconStart="plus" className={styles.giveButton}>
                  Give an item
                </Button>
                <Menu
                  label={"Account menu for " + firstName(user.name)}
                  align="end"
                  items={accountItems}
                  triggerClassName={styles.avatarTrigger}
                  trigger={<Avatar name={user.name} tone="primary" />}
                  header={
                    <>
                      <strong>{firstName(user.name)}</strong>
                      <span>{areaLine(user) || "No area set yet"}</span>
                    </>
                  }
                />
              </>
            ) : onLogin || pathname === routes.home ? null : (
              // The landing has its own Get started button, so the header leaves Sign in out there.
              <Button href={loginHref(pathname && pathname !== routes.home ? pathname : routes.matches)} variant="primary" size="sm">
                Sign in
              </Button>
            )}
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className={styles.main}>
        <div className={styles.container}>{children}</div>
      </main>

      {focus ? null : (
        <footer className={styles.footer}>
          <div className={styles.footerInner}>
            <div className={styles.footerBrand}>
              <Logo href={null} />
              <p>Ask once. Ayllo comes to you.</p>
            </div>
            <nav aria-label="Footer">
              <ul className={styles.footerLinks}>
                <li>
                  <Link href={routes.board}>Board</Link>
                </li>
                <li>
                  <Link href={routes.ask}>Ask for an item</Link>
                </li>
                <li>
                  <Link href={routes.give}>Give an item</Link>
                </li>
                <li>
                  <Link href={signedIn ? routes.settings : routes.login}>{signedIn ? "Settings" : "Sign in"}</Link>
                </li>
              </ul>
            </nav>
            <p className={styles.footerNote}>Free, neighbor to neighbor, in New York City. Meet in a public place. Never share codes or payment details.</p>
          </div>
        </footer>
      )}

      {showTabbar ? (
        <nav aria-label="Main, mobile" className={styles.tabbar}>
          <ul className={styles.tabs}>
            <TabLink href={routes.matches} label="Matches" icon="bell" pathname={pathname} badge={unread} />
            <TabLink href={routes.board} label="Board" icon="grid" pathname={pathname} />
            <li>
              <button type="button" className={styles.plus} aria-haspopup="dialog" aria-label="Give or ask" onClick={() => setSheetOpen(true)}>
                <span className={styles.plusDisc}>
                  <Icon name="plus" size="lg" />
                </span>
              </button>
            </li>
            <TabLink href={routes.me} label="Me" icon="user" pathname={pathname} />
          </ul>
        </nav>
      ) : null}

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="What would you like to do?">
        <ul className={styles.choices}>
          <SheetChoice href={routes.talk} icon="mic" title="Ask out loud" text="Tell Ayllo what you need. It asks a few questions and writes the request." onChoose={() => setSheetOpen(false)} />
          <SheetChoice href={routes.ask} icon="keyboard" title="Ask by typing" text="Fill in a short form instead." onChoose={() => setSheetOpen(false)} />
          <SheetChoice href={routes.give} icon="gift" title="Give an item" text="Take a photo and post it for a neighbor." onChoose={() => setSheetOpen(false)} />
        </ul>
      </Sheet>
    </div>
  );
}

function TabLink({ href, label, icon, pathname, badge }: { href: string; label: string; icon: IconName; pathname: string; badge?: number }) {
  const current = isCurrent(pathname, href);
  return (
    <li>
      <Link href={href} className={cx(styles.tab, current && styles.tabCurrent)} aria-current={current ? "page" : undefined}>
        <span className={styles.tabIcon}>
          <Icon name={icon} size="lg" />
          {badge ? <CountBadge count={badge} label={badge === 1 ? "unread match" : "unread matches"} className={styles.tabBadge} /> : null}
        </span>
        <span className={styles.tabLabel}>{label}</span>
      </Link>
    </li>
  );
}

function SheetChoice({ href, icon, title, text, onChoose }: { href: string; icon: IconName; title: string; text: string; onChoose: () => void }) {
  return (
    <li>
      <Link href={href} className={styles.choice} onClick={onChoose}>
        <span className={styles.choiceIcon} aria-hidden="true">
          <Icon name={icon} size="lg" />
        </span>
        <span className={styles.choiceText}>
          <strong>{title}</strong>
          <span>{text}</span>
        </span>
        <Icon name="chevronRight" />
      </Link>
    </li>
  );
}

/**
 * The frame of every page: skip link, navigation, the page container (max 1200 px), footer.
 * It reads the session and the unread match count from lib/client. Rendered once by app/(redesign)/layout.tsx.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const { user } = useSession();
  const { unread } = useMatches();
  const toast = useToast();

  async function onSignOut() {
    try {
      await signOutAndReset();
      router.push(routes.home);
      toast.success("You’re signed out.");
    } catch {
      toast.error("Could not sign out. Check your connection and try again.");
    }
  }

  return (
    <AppShellView user={user} unread={unread} pathname={pathname} onSignOut={onSignOut}>
      {children}
    </AppShellView>
  );
}
