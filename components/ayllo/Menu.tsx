"use client";

import Link from "next/link";
import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { Icon, type IconName } from "./Icon";
import styles from "./Menu.module.css";
import { cx } from "./cx";

export interface MenuItem {
  id: string;
  label: string;
  icon?: IconName;
  /** A link item. Give either href or onSelect. */
  href?: string;
  onSelect?: () => void;
  /** "danger" for Block, Sign out stays default. */
  tone?: "default" | "danger";
  /** Draw a divider above this item. */
  separated?: boolean;
}

export interface MenuProps {
  /** Accessible name of the trigger: "Account" or "More actions". */
  label: string;
  /** What the trigger shows. Default: the three-dot overflow icon. */
  trigger?: ReactNode;
  items: readonly MenuItem[];
  /** Which edge of the trigger the menu lines up with. */
  align?: "start" | "end";
  /** Optional content above the items, e.g. the person's name and area. */
  header?: ReactNode;
  className?: string;
  /** Extra class for the trigger button. */
  triggerClassName?: string;
}

/**
 * A button that opens a short list of actions: the avatar menu and the quiet overflow menu (Report, Block).
 * Keyboard: Enter, Space or ArrowDown opens; arrows, Home and End move; Escape closes and returns focus.
 */
export function Menu({ label, trigger, items, align = "end", header, className, triggerClassName }: MenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const entries = () => Array.from(list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  function openAndFocus(which: "first" | "last") {
    setOpen(true);
    requestAnimationFrame(() => {
      const all = entries();
      (which === "first" ? all[0] : all[all.length - 1])?.focus();
    });
  }

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) button.current?.focus();
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openAndFocus(event.key === "ArrowDown" ? "first" : "last");
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const all = entries();
    const index = all.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      setOpen(false);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      all[(index + 1) % all.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      all[(index - 1 + all.length) % all.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      all[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      all[all.length - 1]?.focus();
    }
  }

  return (
    <div ref={root} className={cx(styles.root, className)}>
      <button
        ref={button}
        type="button"
        className={cx(styles.trigger, !trigger && styles.iconTrigger, triggerClassName)}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close(false) : openAndFocus("first"))}
        onKeyDown={onTriggerKeyDown}
      >
        {trigger ?? <Icon name="more" />}
      </button>
      {open ? (
        <div ref={list} id={menuId} role="menu" aria-label={label} className={cx(styles.menu, styles[align])} onKeyDown={onMenuKeyDown}>
          {header ? (
            <div className={styles.header} role="presentation">
              {header}
            </div>
          ) : null}
          {items.map((item) => {
            const classes = cx(styles.item, item.tone === "danger" && styles.danger);
            const content = (
              <>
                {item.icon ? <Icon name={item.icon} /> : null}
                <span>{item.label}</span>
              </>
            );
            return (
              <Fragment key={item.id}>
                {item.separated ? <div role="separator" className={styles.separator} /> : null}
                {item.href ? (
                  <Link href={item.href} role="menuitem" tabIndex={-1} className={classes} onClick={() => setOpen(false)}>
                    {content}
                  </Link>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className={classes}
                    onClick={() => {
                      close();
                      item.onSelect?.();
                    }}
                  >
                    {content}
                  </button>
                )}
              </Fragment>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
