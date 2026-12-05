import { nextStepForStatus, type FlowRole } from "@/lib/client/next-step";
import type { StatusInfo } from "@/lib/client/status";

import styles from "./NextStep.module.css";

export function NextStep({ status, role }: { status: StatusInfo; role: FlowRole }) {
  const next = nextStepForStatus(status, role);
  return (
    <span className={styles.next}>
      <span className={styles.label}>{status.stopped || status.step === "given" ? "Outcome" : "Next step"}</span>
      <span><strong>{next.title}</strong> {next.description}</span>
    </span>
  );
}
