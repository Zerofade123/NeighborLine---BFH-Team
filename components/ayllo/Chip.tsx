"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import styles from "./Chip.module.css";
import { Icon, type IconName } from "./Icon";
import { cx } from "./cx";

export interface ChipProps {
  /** What the value is, e.g. "Color". Optional for plain chips. */
  label?: string;
  /** The value, e.g. "grey". */
  value: string;
  icon?: IconName;
  /** primary: understood or confirmed · accent: suggested by Ayllo, waiting for the person to check. */
  tone?: "neutral" | "primary" | "accent";
  /** Shows a remove button. */
  onRemove?: () => void;
  /** Makes the chip editable: press it, type, Enter to save, Escape to cancel. An empty value removes it. */
  onEdit?: (value: string) => void;
  /** Longest accepted value when editing. */
  maxLength?: number;
  className?: string;
}

/**
 * A small pill for one fact: static, removable, or editable in place.
 * Give uses editable chips for suggested attributes; Talk uses static chips for what was understood.
 */
export function Chip({ label, value, icon, tone = "neutral", onRemove, onEdit, maxLength = 40, className }: ChipProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const name = label ? label + ": " + value : value;

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  function commit() {
    const next = draft.trim();
    setEditing(false);
    if (next !== value) onEdit?.(next);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setDraft(value);
      setEditing(false);
      requestAnimationFrame(() => trigger.current?.focus());
    }
  }

  const body = (
    <>
      {icon ? <Icon name={icon} size="sm" /> : null}
      {label ? <span className={styles.label}>{label}</span> : null}
      <span className={styles.value}>{value}</span>
    </>
  );

  return (
    <span className={cx(styles.chip, styles[tone], editing && styles.editing, className)}>
      {editing ? (
        <>
          {label ? <span className={styles.label}>{label}</span> : null}
          <input
            ref={input}
            className={styles.input}
            value={draft}
            maxLength={maxLength}
            size={Math.max(4, draft.length + 1)}
            aria-label={label ? "Edit " + label.toLowerCase() : "Edit"}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={onKeyDown}
          />
        </>
      ) : onEdit ? (
        <button
          ref={trigger}
          type="button"
          className={styles.edit}
          aria-label={"Edit " + name}
          onClick={() => {
            setDraft(value);
            setEditing(true);
          }}
        >
          {body}
          <Icon name="edit" size="sm" className={styles.pencil} />
        </button>
      ) : (
        <span className={styles.static}>{body}</span>
      )}
      {onRemove && !editing ? (
        <button type="button" className={styles.remove} aria-label={"Remove " + name} onClick={onRemove}>
          <Icon name="close" size="sm" />
        </button>
      ) : null}
    </span>
  );
}
