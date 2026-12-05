import Link from "next/link";
import type { ReactNode } from "react";

import { Icon } from "./Icon";
import styles from "./Page.module.css";
import { cx } from "./cx";

export interface ContainerProps {
  /** default 1200 px, narrow 720 px (forms, detail), reading 62ch (text). */
  size?: "default" | "narrow" | "reading";
  as?: "div" | "section" | "article";
  children: ReactNode;
  className?: string;
}

/**
 * Centers content and applies the page gutters. AppShell already wraps every page in a default
 * Container: use this one only to narrow a page (`size="narrow"`) from the inside.
 */
export function Container({ size = "default", as: Tag = "div", children, className }: ContainerProps) {
  return <Tag className={cx(styles.container, styles[size], className)}>{children}</Tag>;
}

export interface PageHeaderProps {
  /** The page's only h1. */
  title: ReactNode;
  description?: ReactNode;
  /** A link back to the parent page, shown above the title: { href: "/matches", label: "Matches" }. */
  back?: { href: string; label: string };
  /** Buttons on the right (under the title on mobile). One primary action at most. */
  actions?: ReactNode;
  /** Use the large display size (landing, Talk to Ayllo). */
  display?: boolean;
  className?: string;
}

/** The top of every page: optional back link, the h1, one line of help, and the page's actions. */
export function PageHeader({ title, description, back, actions, display = false, className }: PageHeaderProps) {
  return (
    <header className={cx(styles.header, className)}>
      {back ? (
        <Link href={back.href} className={styles.back}>
          <Icon name="back" size="sm" />
          <span>{back.label}</span>
        </Link>
      ) : null}
      <div className={styles.row}>
        <div className={styles.titles}>
          <h1 className={cx(styles.title, display && styles.display)}>{title}</h1>
          {description ? <p className={styles.description}>{description}</p> : null}
        </div>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </header>
  );
}

export interface SectionProps {
  title: ReactNode;
  description?: ReactNode;
  /** A quiet action on the right of the heading, e.g. "See all". */
  action?: ReactNode;
  headingLevel?: 2 | 3;
  children: ReactNode;
  className?: string;
}

/** A titled block of a page, with the standard spacing between sections. */
export function Section({ title, description, action, headingLevel = 2, children, className }: SectionProps) {
  const Heading = ("h" + headingLevel) as "h2" | "h3";
  return (
    <section className={cx(styles.section, className)}>
      <div className={styles.sectionHead}>
        <div className={styles.titles}>
          <Heading className={styles.sectionTitle}>{title}</Heading>
          {description ? <p className={styles.description}>{description}</p> : null}
        </div>
        {action ? <div className={styles.actions}>{action}</div> : null}
      </div>
      {children}
    </section>
  );
}
