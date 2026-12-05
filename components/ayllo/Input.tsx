"use client";

import type { InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

import { useFieldControl } from "./Field";
import { Icon, type IconName } from "./Icon";
import styles from "./Input.module.css";
import { cx } from "./cx";

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  /** Decorative icon inside the field, e.g. "search" or "pin". */
  iconStart?: IconName;
  /** A small control at the end of the field, e.g. a send IconButton. */
  end?: ReactNode;
  ref?: Ref<HTMLInputElement>;
}

/** One-line text input. Place it inside <Field>, or pass aria-label when it stands alone. */
export function Input({ iconStart, end, className, ref, id, required, "aria-describedby": describedBy, ...rest }: InputProps) {
  const control = useFieldControl({ id, required, "aria-describedby": describedBy });
  return (
    <span className={cx(styles.wrap, className)}>
      {iconStart ? <Icon name={iconStart} className={styles.iconStart} /> : null}
      <input ref={ref} className={cx(styles.control, iconStart && styles.withIcon, end ? styles.withEnd : undefined)} {...control} {...rest} />
      {end ? <span className={styles.end}>{end}</span> : null}
    </span>
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  ref?: Ref<HTMLTextAreaElement>;
}

/** Multi-line text input. Grows with `rows`; the person can resize it vertically. */
export function Textarea({ className, ref, id, required, rows = 4, "aria-describedby": describedBy, ...rest }: TextareaProps) {
  const control = useFieldControl({ id, required, "aria-describedby": describedBy });
  return <textarea ref={ref} rows={rows} className={cx(styles.control, styles.textarea, className)} {...control} {...rest} />;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** Decorative icon inside the field, e.g. "pin" for a neighborhood filter. */
  iconStart?: IconName;
  ref?: Ref<HTMLSelectElement>;
}

/** Native select with the Ayllo look. Pass <option> elements as children. */
export function Select({ iconStart, className, ref, id, required, children, "aria-describedby": describedBy, ...rest }: SelectProps) {
  const control = useFieldControl({ id, required, "aria-describedby": describedBy });
  return (
    <span className={cx(styles.wrap, className)}>
      {iconStart ? <Icon name={iconStart} className={styles.iconStart} /> : null}
      <select ref={ref} className={cx(styles.control, styles.select, iconStart && styles.withIcon)} {...control} {...rest}>
        {children}
      </select>
      <Icon name="chevron" className={styles.chevron} />
    </span>
  );
}
