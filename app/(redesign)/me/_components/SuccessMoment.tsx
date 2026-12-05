import type { ReactNode } from "react";

import { Icon } from "@/components/ayllo/Icon";
import { cx } from "@/components/ayllo/cx";

import styles from "./me.module.css";

/** A check that pops in with a soft ring, then the message. Reduced motion: no movement (the tokens drop to 1 ms). */
export function SuccessMoment({ children }: { children: ReactNode }) {
  return (
    <div className={styles.success} role="status">
      <span className={cx(styles.successMark, styles.successRing)} aria-hidden="true">
        <Icon name="check" size="lg" />
      </span>
      <div>{children}</div>
    </div>
  );
}
