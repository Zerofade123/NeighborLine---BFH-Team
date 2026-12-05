import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from "react";

import styles from "./Button.module.css";
import { Icon, type IconName } from "./Icon";
import { cx } from "./cx";

interface CommonProps {
  /** primary: the one main action of a view. secondary: other actions. quiet: low-emphasis, text-like. */
  variant?: "primary" | "secondary" | "quiet";
  /** "danger" for destructive confirmations (block, remove number). */
  tone?: "default" | "danger";
  /** sm 36 px (44 px touch area), md 48 px, lg 56 px. */
  size?: "sm" | "md" | "lg";
  iconStart?: IconName;
  iconEnd?: IconName;
  /** Shows a spinner, sets aria-busy and blocks clicks. Keep the label: it stays readable. */
  loading?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
  className?: string;
}

export type ButtonProps = CommonProps &
  (
    | ({ href?: undefined; ref?: Ref<HTMLButtonElement> } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">)
    | ({ href: string; ref?: Ref<HTMLAnchorElement>; disabled?: boolean } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className" | "children" | "href">)
  );

/**
 * The Ayllo button. Renders a link when `href` is set, a button otherwise.
 * Labels are verbs in sentence case: "Give an item", "I’m interested", "Plan pickup".
 */
export function Button(props: ButtonProps) {
  const { variant = "secondary", tone = "default", size = "md", iconStart, iconEnd, loading = false, fullWidth = false, children, className, ...rest } = props;
  const classes = cx(styles.button, styles[variant], styles[size], tone === "danger" && styles.danger, fullWidth && styles.full, loading && styles.loading, className);
  const iconSize = size === "sm" ? "sm" : "md";
  const content = (
    <>
      {loading ? <span className={styles.spinner} aria-hidden="true" /> : iconStart ? <Icon name={iconStart} size={iconSize} /> : null}
      <span className={styles.label}>{children}</span>
      {iconEnd && !loading ? <Icon name={iconEnd} size={iconSize} /> : null}
    </>
  );

  if (rest.href !== undefined) {
    const { href, disabled, ref, ...anchor } = rest;
    if (disabled || loading) {
      return (
        <span className={classes} aria-disabled="true" aria-busy={loading || undefined}>
          {content}
        </span>
      );
    }
    const external = /^(?:[a-z]+:)?\/\//i.test(href) || href.startsWith("mailto:") || href.startsWith("tel:");
    return external ? (
      <a ref={ref} href={href} className={classes} {...anchor}>
        {content}
      </a>
    ) : (
      <Link ref={ref} href={href} className={classes} {...anchor}>
        {content}
      </Link>
    );
  }

  const { type = "button", disabled, ref, ...button } = rest as Extract<ButtonProps, { href?: undefined }>;
  return (
    <button ref={ref} type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...button}>
      {content}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label"> {
  icon: IconName;
  /** Required: what the button does, e.g. "Close" or "More actions". */
  label: string;
  variant?: "secondary" | "quiet";
  size?: "sm" | "md";
  ref?: Ref<HTMLButtonElement>;
}

/** A round, icon-only button. Always 44 px or more to touch. */
export function IconButton({ icon, label, variant = "quiet", size = "md", className, type = "button", ref, ...rest }: IconButtonProps) {
  return (
    <button ref={ref} type={type} aria-label={label} title={label} className={cx(styles.button, styles.iconOnly, styles[variant], styles[size], className)} {...rest}>
      <Icon name={icon} />
    </button>
  );
}
