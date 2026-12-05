"use client";

import { createContext, useContext, useId, useMemo, type ReactNode } from "react";

import styles from "./Field.module.css";
import { Icon } from "./Icon";
import { cx } from "./cx";

interface FieldContext {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
}

const Context = createContext<FieldContext | null>(null);

/**
 * Wiring for a control placed inside a <Field>: the id that the label points to,
 * the ids of the hint and the error, and the invalid/required flags.
 * Input, Textarea and Select call this themselves; use it for a custom control.
 */
export function useFieldControl(own: { id?: string; "aria-describedby"?: string; required?: boolean } = {}) {
  const field = useContext(Context);
  const describedBy = [own["aria-describedby"], field?.describedBy].filter(Boolean).join(" ") || undefined;
  return {
    id: own.id ?? field?.id,
    "aria-describedby": describedBy,
    "aria-invalid": field?.invalid ? (true as const) : undefined,
    required: own.required ?? (field?.required || undefined),
  };
}

export interface FieldProps {
  label: string;
  /** Help text under the label. Keep it to one sentence. */
  hint?: ReactNode;
  /** Error message. When set, the control is marked invalid and the message is announced. */
  error?: string | null;
  /** Adds "Optional" after the label. */
  optional?: boolean;
  required?: boolean;
  /** A counter or a small action on the right of the label, e.g. "0 / 4". */
  aside?: ReactNode;
  /** Hide the label visually while keeping it for screen readers (search boxes). */
  hideLabel?: boolean;
  /** One control: Input, Textarea, Select, or a custom control using useFieldControl(). */
  children: ReactNode;
  className?: string;
}

/** Label, hint and error around one form control, wired for assistive technology. */
export function Field({ label, hint, error, optional, required = false, aside, hideLabel, children, className }: FieldProps) {
  const id = useId();
  const hintId = hint ? id + "-hint" : undefined;
  const errorId = error ? id + "-error" : undefined;
  const value = useMemo<FieldContext>(
    () => ({ id, describedBy: [errorId, hintId].filter(Boolean).join(" ") || undefined, invalid: !!error, required }),
    [id, errorId, hintId, error, required],
  );
  return (
    <div className={cx(styles.field, className)}>
      <div className={cx(styles.head, hideLabel && "ayllo-sr-only")}>
        <label className={styles.label} htmlFor={id}>
          {label}
          {optional ? <span className={styles.optional}> · Optional</span> : null}
        </label>
        {aside ? <span className={styles.aside}>{aside}</span> : null}
      </div>
      <Context.Provider value={value}>{children}</Context.Provider>
      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={styles.error} role="alert">
          <Icon name="alert" size="sm" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
