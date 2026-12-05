"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Icon } from "./Icon";
import styles from "./Toast.module.css";
import { cx } from "./cx";

export interface ToastOptions {
  /** success for something that worked, danger for a failure, info otherwise. */
  tone?: "info" | "success" | "danger";
  /** One optional action, e.g. { label: "View", onAction }. */
  action?: { label: string; onAction: () => void };
  /** Milliseconds on screen. Default 5000; failures stay 8000. */
  duration?: number;
}

interface ToastEntry extends ToastOptions {
  id: number;
  message: string;
}

export interface ToastApi {
  /** Show a short message. Returns its id. */
  toast: (message: string, options?: ToastOptions) => number;
  success: (message: string, options?: Omit<ToastOptions, "tone">) => number;
  error: (message: string, options?: Omit<ToastOptions, "tone">) => number;
  dismiss: (id: number) => void;
}

const Context = createContext<ToastApi | null>(null);
const MAX_VISIBLE = 3;

/**
 * Short confirmations after an action: "Your request is live", "Pickup plan saved".
 * const { success, error } = useToast();  success("Your area is saved.");
 * Use a toast for the result of an action; use <Notice> for something the person must read.
 */
export function useToast(): ToastApi {
  const api = useContext(Context);
  if (!api) throw new Error("useToast must be used inside <ToastProvider> (it is in the redesign layout).");
  return api;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((entry) => entry.id !== id));
  }, []);

  const toast = useCallback((message: string, options: ToastOptions = {}) => {
    const id = ++nextId.current;
    setToasts((current) => [...current.slice(-(MAX_VISIBLE - 1)), { id, message, ...options }]);
    return id;
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      toast,
      dismiss,
      success: (message, options) => toast(message, { ...options, tone: "success" }),
      error: (message, options) => toast(message, { ...options, tone: "danger" }),
    }),
    [toast, dismiss],
  );

  return (
    <Context.Provider value={api}>
      {children}
      {/* The live region is always in the page, so screen readers announce each new toast. */}
      <div className={styles.viewport} role="region" aria-label="Notifications">
        <div role="status" aria-live="polite" className={styles.stack}>
          {toasts.map((entry) => (
            <ToastItem key={entry.id} entry={entry} onDismiss={dismiss} />
          ))}
        </div>
      </div>
    </Context.Provider>
  );
}

function ToastItem({ entry, onDismiss }: { entry: ToastEntry; onDismiss: (id: number) => void }) {
  const { id, tone = "info", duration = tone === "danger" ? 8000 : 5000 } = entry;
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => onDismiss(id), duration);
    return () => window.clearTimeout(timer);
  }, [id, duration, paused, onDismiss]);

  return (
    <div
      className={cx(styles.toast, styles[tone])}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon name={tone === "success" ? "check" : tone === "danger" ? "alert" : "info"} className={styles.icon} />
      <p className={styles.message}>{entry.message}</p>
      {entry.action ? (
        <button
          type="button"
          className={styles.action}
          onClick={() => {
            entry.action?.onAction();
            onDismiss(id);
          }}
        >
          {entry.action.label}
        </button>
      ) : null}
      <button type="button" className={styles.dismiss} aria-label="Dismiss" onClick={() => onDismiss(id)}>
        <Icon name="close" size="sm" />
      </button>
    </div>
  );
}
