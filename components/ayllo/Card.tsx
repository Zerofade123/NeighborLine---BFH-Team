import Link from "next/link";
import type { HTMLAttributes, ReactNode } from "react";

import styles from "./Card.module.css";
import { Icon, type IconName } from "./Icon";
import { cx } from "./cx";

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** The element to render. Use "article" for a self-contained item, "section" for a titled block. */
  as?: "div" | "article" | "section" | "li";
  /** Inner spacing: none (for cards with a photo edge to edge), md 16 px, lg 24 px. */
  padding?: "none" | "md" | "lg";
  /** Makes the whole card a link, with the hover lift. */
  href?: string;
  /** Hover lift without a link, for a card that contains its own stretched link or button. */
  interactive?: boolean;
  /** A quiet card on the page background, without the white surface and the shadow. */
  flat?: boolean;
  children: ReactNode;
}

/** The basic surface: white, 12 px radius, 1 px border, one soft shadow. */
export function Card({ as: Tag = "div", padding = "lg", href, interactive, flat, className, children, ...rest }: CardProps) {
  const classes = cx(styles.card, styles["pad-" + padding], (href || interactive) && styles.interactive, flat && styles.flat, className);
  if (href) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }
  return (
    <Tag className={classes} {...rest}>
      {children}
    </Tag>
  );
}

export interface NoticeProps {
  /** info: neutral explanation · success · warning: needs attention · danger: an error or a refusal. */
  tone?: "info" | "success" | "warning" | "danger";
  /** Overrides the default icon of the tone. */
  icon?: IconName;
  title?: string;
  children?: ReactNode;
  /** A Button or a link, shown under the text. */
  action?: ReactNode;
  /** Announce the notice when it appears: "status" for results, "alert" for errors. */
  role?: "status" | "alert";
  className?: string;
}

const noticeIcons: Record<NonNullable<NoticeProps["tone"]>, IconName> = { info: "info", success: "check", warning: "alert", danger: "alert" };

/** An inline message inside a page: a plain note, a success, a warning or an error. */
export function Notice({ tone = "info", icon, title, children, action, role, className }: NoticeProps) {
  return (
    <div className={cx(styles.notice, styles["notice-" + tone], className)} role={role}>
      <Icon name={icon ?? noticeIcons[tone]} className={styles.noticeIcon} />
      <div className={styles.noticeBody}>
        {title ? <p className={styles.noticeTitle}>{title}</p> : null}
        {children ? <div className={styles.noticeText}>{children}</div> : null}
        {action ? <div className={styles.noticeAction}>{action}</div> : null}
      </div>
    </div>
  );
}
