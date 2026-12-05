"use client";
/* One interest request I sent: the item, its status, the pickup plan once chosen, Withdraw while pending. */
import { useState } from "react";

import { Button } from "@/components/ayllo/Button";
import { Card, Notice } from "@/components/ayllo/Card";
import { StatusLine } from "@/components/ayllo/StatusLine";
import { NextStep } from "@/components/ayllo/NextStep";
import { useToast } from "@/components/ayllo/Toast";
import { needItem, timeLeft } from "@/lib/client/format";
import { refreshAfterChange } from "@/lib/client/hooks";
import { withdrawRequest } from "@/lib/client/listings";
import { statusForRequest } from "@/lib/client/status";
import type { RequestView } from "@/lib/client/types";

import styles from "./NeedCard.module.css";
import { compactStatus, errorText } from "./shared";

export function SentRequest({ request }: { request: RequestView }) {
  const toast = useToast();
  const [withdrawing, setWithdrawing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const status = statusForRequest(request);
  const forNeed = request.needTitle ? needItem(request.needTitle) : "";
  const pending = request.state === "pending";
  const left = timeLeft(request.expiresAt);

  async function withdraw() {
    setWithdrawing(true);
    setFailure(null);
    try {
      await withdrawRequest(request.id);
      await refreshAfterChange();
      toast.success("Request withdrawn.");
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setWithdrawing(false);
    }
  }

  return (
    <Card as="article" padding="lg" className={status.stopped ? styles.closed : styles.card}>
      <div className={styles.head}>
        <h3 className={styles.title}>{request.title}</h3>
        {forNeed ? <p className={styles.meta}>For: {forNeed}</p> : null}
      </div>
      <StatusLine variant="compact" {...compactStatus(status)} />
      <NextStep status={status} role="recipient" />
      {request.state === "accepted" && request.handoff ? (
        <Notice tone="success" title="Pickup plan">
          <p className={styles.plan}>{request.handoff}</p>
        </Notice>
      ) : null}
      {failure ? (
        <Notice tone="danger" role="alert">
          {failure}
        </Notice>
      ) : null}
      {pending ? (
        <div className={styles.actions}>
          <Button variant="quiet" size="sm" loading={withdrawing} onClick={() => void withdraw()}>
            Withdraw
          </Button>
          {left !== "expired" ? <span className={styles.meta}>Expires {left}</span> : null}
        </div>
      ) : null}
    </Card>
  );
}
