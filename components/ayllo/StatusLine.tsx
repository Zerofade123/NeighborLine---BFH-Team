import { STATUS_STEPS, stepIndex, type StatusInfo, type StatusStepId } from "@/lib/client/status";

import styles from "./StatusLine.module.css";
import { Icon } from "./Icon";
import { cx } from "./cx";

export interface StatusLineProps {
  /** The step reached, from lib/client/status.ts. null: the line has not started. */
  step: StatusStepId | null;
  /** The flow ended before "Given" (expired, withdrawn, declined). Drawn muted. */
  stopped?: boolean;
  /** One sentence under the line: "Waiting for the giver to choose". */
  label?: string;
  /** full: six named steps, for item and match pages. compact: six small segments and the current step, for cards. */
  variant?: "full" | "compact";
  className?: string;
}

/** Shorthand: <StatusLine {...statusProps(statusForRequest(request))} />. */
export function statusProps(info: StatusInfo): Pick<StatusLineProps, "step" | "stopped" | "label"> {
  return { step: info.step, stopped: info.stopped, label: info.label };
}

/**
 * The one status line of Ayllo, the same on every screen:
 * Asked → Matched → Requested → Chosen → Pickup planned → Given.
 */
export function StatusLine({ step, stopped = false, label, variant = "full", className }: StatusLineProps) {
  const current = stepIndex(step);
  const currentLabel = current >= 0 ? STATUS_STEPS[current].label : "Not started";
  const summary = "Status: " + currentLabel + (current >= 0 ? ", step " + (current + 1) + " of " + STATUS_STEPS.length : "") + (stopped ? ", stopped" : "");

  if (variant === "compact") {
    // "Given · Given" says nothing twice: the sentence is shown only when it adds something.
    const detail = label && current >= 0 && label.trim().toLowerCase() !== currentLabel.toLowerCase() ? label : null;
    return (
      <div className={cx(styles.compact, stopped && styles.stopped, className)}>
        <span className="ayllo-sr-only">{summary}.</span>
        <span className={styles.segments} aria-hidden="true">
          {STATUS_STEPS.map((entry, index) => (
            <span key={entry.id} className={cx(styles.segment, index <= current && styles.segmentDone, index === current && styles.segmentCurrent)} />
          ))}
        </span>
        <span className={styles.compactLabel}>
          <span aria-hidden="true">{current >= 0 ? currentLabel : (label ?? currentLabel)}</span>
          {detail ? <span className={styles.compactDetail}> · {detail}</span> : null}
        </span>
      </div>
    );
  }

  return (
    <div className={cx(styles.full, stopped && styles.stopped, className)}>
      <ol className={styles.steps} aria-label={summary}>
        {STATUS_STEPS.map((entry, index) => {
          const state = index < current ? "done" : index === current ? "current" : "upcoming";
          return (
            <li key={entry.id} className={cx(styles.step, styles[state])} aria-current={state === "current" ? "step" : undefined}>
              <span className={styles.dot} aria-hidden="true">
                {state === "done" || (state === "current" && entry.id === "given") ? <Icon name="check" size="sm" /> : null}
              </span>
              <span className={styles.stepLabel}>
                {entry.label}
                <span className="ayllo-sr-only">{state === "done" ? ", done" : state === "current" ? ", current step" : ", not yet"}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {label ? <p className={styles.label}>{label}</p> : null}
    </div>
  );
}
