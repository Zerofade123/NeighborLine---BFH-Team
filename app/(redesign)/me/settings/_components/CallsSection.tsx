"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ayllo/Button";
import { Card, Notice } from "@/components/ayllo/Card";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { Section } from "@/components/ayllo/Page";
import { StatusLine, statusProps } from "@/components/ayllo/StatusLine";
import { useToast } from "@/components/ayllo/Toast";
import { relativeTime } from "@/lib/client/format";
import { useCallJobs } from "@/lib/client/hooks";
import { callInProgress, callSentence, canRetryCall, statusForCall } from "@/lib/client/status";
import type { CallJob } from "@/lib/client/types";
import { retryCall } from "@/lib/client/voice";

import { SectionError, SectionLoading } from "./SectionState";
import styles from "./settings.module.css";
import { useErrorMessage } from "./useErrorMessage";

/** Call history, newest first, with one retry for a failed or unanswered call. */
export function CallsSection() {
  // Poll every 10 s only while a call is being placed.
  const [live, setLive] = useState(false);
  const calls = useCallJobs(live);
  const jobs = calls.data?.jobs;
  useEffect(() => {
    setLive(!!jobs?.some(callInProgress));
  }, [jobs]);

  return (
    <Section title="Call history" description="Every phone introduction Ayllo placed for you.">
      {calls.data?.jobs.length ? (
        <Card as="div" className={styles.card}>
          <ul className={styles.rows}>
            {calls.data.jobs.map((job) => (
              <CallRow key={job.id} job={job} serviceEnabled={calls.data?.config.enabled ?? false} onRetried={calls.refresh} />
            ))}
          </ul>
        </Card>
      ) : calls.data ? (
        <EmptyState compact headingLevel={3} icon="phone" title="No calls yet" description="Calls only happen if you turn them on." />
      ) : calls.error ? (
        <SectionError title="Your call history didn't load" message={calls.error.message} onRetry={calls.refresh} />
      ) : (
        <Card as="div" className={styles.card}>
          <SectionLoading label="Loading your call history" />
        </Card>
      )}
    </Section>
  );
}

function CallRow({ job, serviceEnabled, onRetried }: { job: CallJob; serviceEnabled: boolean; onRetried: () => Promise<void> }) {
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function retry() {
    setRetrying(true);
    setError(null);
    try {
      await retryCall(job.id);
      toast.success("Ayllo will try once more.");
      await onRetried();
    } catch (failure) {
      setError(errorMessage(failure, "This call can't be retried."));
    } finally {
      setRetrying(false);
    }
  }

  return (
    <li className={styles.row}>
      <div className={styles.rowMain}>
        <span className={styles.rowTitle}>{job.title}</span>
        <span className={styles.sentence}>{callSentence(job)}</span>
        <span className={styles.meta}>
          {job.role === "giver" ? "Your item" : "For your need"} · {relativeTime(job.updatedAt)}
        </span>
        <StatusLine {...statusProps(statusForCall(job))} label={undefined} variant="compact" />
        {error ? (
          <Notice tone="danger" role="alert">
            {error}
          </Notice>
        ) : null}
      </div>
      {canRetryCall(job, serviceEnabled) ? (
        <Button size="sm" iconStart="refresh" loading={retrying} onClick={retry}>
          Try again
        </Button>
      ) : null}
    </li>
  );
}
