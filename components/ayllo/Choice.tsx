"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from "react";

import styles from "./Choice.module.css";
import { Icon } from "./Icon";
import { cx } from "./cx";

interface ChoiceProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "children"> {
  /** The visible label. Write it as a clear statement: "Call me when something matches my need". */
  label: ReactNode;
  /** One sentence of explanation under the label. */
  description?: ReactNode;
  ref?: Ref<HTMLInputElement>;
}

/** A checkbox with its label. The whole row is clickable and at least 44 px tall. */
export function Checkbox({ label, description, className, id, ref, ...rest }: ChoiceProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const descriptionId = description ? inputId + "-description" : undefined;
  return (
    <div className={cx(styles.row, rest.disabled && styles.disabled, className)}>
      <span className={styles.boxWrap}>
        <input ref={ref} id={inputId} type="checkbox" className={styles.checkbox} aria-describedby={descriptionId} {...rest} />
        <Icon name="check" size="sm" className={styles.tick} />
      </span>
      <span className={styles.text}>
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
        {description ? (
          <span id={descriptionId} className={styles.description}>
            {description}
          </span>
        ) : null}
      </span>
    </div>
  );
}

/**
 * An on/off switch for a setting that takes effect as a clear choice
 * (phone and call consent). Announced as a switch; the label sits on the left, the switch on the right.
 */
export function Toggle({ label, description, className, id, ref, ...rest }: ChoiceProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const descriptionId = description ? inputId + "-description" : undefined;
  return (
    <div className={cx(styles.row, styles.toggleRow, rest.disabled && styles.disabled, className)}>
      <span className={styles.text}>
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
        {description ? (
          <span id={descriptionId} className={styles.description}>
            {description}
          </span>
        ) : null}
      </span>
      <input ref={ref} id={inputId} type="checkbox" role="switch" className={styles.switch} aria-describedby={descriptionId} {...rest} />
    </div>
  );
}

export interface RadioPillsProps<T extends string | number> {
  /** The question, shown as the group legend: "How far can you go to pick something up?" */
  legend: string;
  /** Hide the legend visually when a heading right above already asks the question. */
  hideLegend?: boolean;
  name: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  hint?: ReactNode;
  disabled?: boolean;
  className?: string;
}

/** A single choice shown as a row of pills. Used for the My area radius: neighborhood only, 1, 3, 5, 10 miles. */
export function RadioPills<T extends string | number>({ legend, hideLegend, name, options, value, onChange, hint, disabled, className }: RadioPillsProps<T>) {
  const id = useId();
  const hintId = hint ? id + "-hint" : undefined;
  return (
    <fieldset className={cx(styles.pills, className)} disabled={disabled} aria-describedby={hintId}>
      <legend className={cx(styles.legend, hideLegend && "ayllo-sr-only")}>{legend}</legend>
      <div className={styles.pillRow}>
        {options.map((option) => (
          <label key={String(option.value)} className={styles.pill}>
            <input
              type="radio"
              name={name}
              value={String(option.value)}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className={styles.pillInput}
            />
            <span className={styles.pillLabel}>{option.label}</span>
          </label>
        ))}
      </div>
      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
    </fieldset>
  );
}
