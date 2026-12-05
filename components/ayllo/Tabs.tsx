"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";

import styles from "./Tabs.module.css";
import { cx } from "./cx";

export interface TabItem<T extends string> {
  id: T;
  label: string;
  /** A small number after the label, e.g. requests to review. Hidden when 0. */
  count?: number;
  /** What the count means, for screen readers: " to review" (default), " items", etc. */
  countLabel?: string;
}

export interface TabsProps<T extends string> {
  /** Names the tab list for assistive technology, e.g. "Board". */
  label: string;
  /** Prefix for the tab and panel ids. Use the same value on every <TabPanel>. */
  idBase: string;
  tabs: readonly TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** Stretch the tabs across the full width (mobile page tabs). */
  fill?: boolean;
  className?: string;
}

/**
 * A tab list with the standard keyboard pattern: arrow keys move between tabs,
 * Home and End jump to the first and the last, Tab moves into the panel.
 */
export function Tabs<T extends string>({ label, idBase, tabs, value, onChange, fill, className }: TabsProps<T>) {
  const list = useRef<HTMLDivElement>(null);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((tab) => tab.id === value);
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    onChange(tabs[next].id);
    list.current?.querySelector<HTMLButtonElement>(`#${CSS.escape(idBase + "-tab-" + tabs[next].id)}`)?.focus();
  }

  return (
    <div ref={list} role="tablist" aria-label={label} className={cx(styles.list, fill && styles.fill, className)} onKeyDown={onKeyDown}>
      {tabs.map((tab) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            id={idBase + "-tab-" + tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={idBase + "-panel-" + tab.id}
            tabIndex={selected ? 0 : -1}
            className={cx(styles.tab, selected && styles.selected)}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
            {tab.count ? (
              <span className={styles.count}>
                {tab.count}
                <span className="ayllo-sr-only">{tab.countLabel ?? " to review"}</span>
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export interface TabPanelProps {
  idBase: string;
  id: string;
  /** Only the active panel is rendered. */
  active: boolean;
  children: ReactNode;
  className?: string;
}

export function TabPanel({ idBase, id, active, children, className }: TabPanelProps) {
  if (!active) return null;
  return (
    <div id={idBase + "-panel-" + id} role="tabpanel" aria-labelledby={idBase + "-tab-" + id} tabIndex={0} className={cx(styles.panel, className)}>
      {children}
    </div>
  );
}
