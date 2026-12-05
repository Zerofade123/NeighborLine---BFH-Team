"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { Notice } from "@/components/ayllo/Card";
import { useToast } from "@/components/ayllo/Toast";
import { toApiError } from "@/lib/client/api";
import { firstName } from "@/lib/client/format";
import { refreshAfterChange } from "@/lib/client/hooks";
import { withdrawRequest } from "@/lib/client/listings";
import { loginHref } from "@/lib/client/session";
import { statusForRequest } from "@/lib/client/status";
import type { Listing, RequestView } from "@/lib/client/types";

import { InterestForm } from "./InterestForm";
import styles from "./item.module.css";

export interface ItemActionsProps {
  item: Listing;
  /** The person's own interest request for this item, when there is one. */
  request?: RequestView | null;
  /** undefined while the session loads, false when signed out. */
  signedIn: boolean | undefined;
  /** The need this item was matched to (match page). */
  needId?: string;
}

/**
 * The one main action of an item or a match, chosen by where things stand:
 * I'm interested → waiting for the giver (Withdraw) → chosen, with the pickup plan → given.
 */
export function ItemActions({ item, request, signedIn, needId }: ItemActionsProps) {
  const router = useRouter();
  const pathname = usePathname() ?? routes.item(item.id);
  const toast = useToast();
  const giver = firstName(item.name);
  const [asking, setAsking] = useState(false);
  const [justSent, setJustSent] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (item.mine) {
    if (item.kind === "request") return (
      <Notice tone="info" icon="search" title="This is your posted need" action={<Button href={routes.needs} variant="primary">View requesting activity</Button>}>
        Track suggestions, requests sent to givers, and pickup plans in My activity, under Requesting.
      </Notice>
    );
    return (
      <Notice tone="info" icon="gift" title="This is your item" action={<Button href={"/me/items/" + encodeURIComponent(item.id)} variant="primary">Manage it</Button>}>
        See who asked for it, choose one neighbor and plan the pickup.
      </Notice>
    );
  }

  if (item.sample) {
    return (
      <Notice tone="info" title="This is an example" action={<Button href={routes.ask} variant="secondary">Ask for something</Button>}>
        Post a real need and Ayllo will watch for it.
      </Notice>
    );
  }

  if (signedIn === false) {
    return (
      <div className={styles.actions}>
        <Button href={loginHref(pathname)} variant="primary" size="lg" iconStart="user">
          Sign in to show interest
        </Button>
        <p className={styles.note}>Showing interest does not reserve the item.</p>
      </div>
    );
  }

  async function withdraw(requestId: string) {
    setWithdrawing(true);
    setError(null);
    try {
      await withdrawRequest(requestId);
      await refreshAfterChange();
      setJustSent(false);
      toast.success("Request withdrawn.");
    } catch (cause) {
      const apiError = toApiError(cause);
      if (apiError.signIn) router.push(loginHref(pathname));
      else setError(apiError.message);
    } finally {
      setWithdrawing(false);
    }
  }

  const live = request && request.state !== "withdrawn" ? request : null;

  if (live?.state === "pending") {
    return (
      <div className={styles.actions}>
        {justSent ? (
          <Notice tone="success" role="status" title={"Your request is with " + giver}>
            Interest does not reserve the item: {giver} chooses one neighbor.
          </Notice>
        ) : (
          <div className={styles.waiting}>
            <span className={styles.pulse} aria-hidden="true" />
            <p>
              <strong>{giver} has your request.</strong> You&rsquo;ll see it here as soon as {giver} chooses a neighbor.
            </p>
          </div>
        )}
        <div className={styles.formActions}>
          <Button variant="quiet" onClick={() => withdraw(live.id)} loading={withdrawing}>
            Withdraw
          </Button>
        </div>
        {error ? (
          <Notice tone="danger" role="alert">
            {error}
          </Notice>
        ) : null}
      </div>
    );
  }

  if (live?.state === "accepted") {
    return live.handoff ? (
      <Notice tone="success" icon="calendar" title="Pickup plan">
        <span className={styles.plan}>{live.handoff}</span>
        <span className={styles.planHint}>Only you and {giver} see this. Meet in a public place.</span>
      </Notice>
    ) : (
      <Notice tone="success" title="You were chosen">
        {giver} is adding a pickup plan. It will appear here.
      </Notice>
    );
  }

  if (live?.state === "completed") {
    return (
      <Notice tone="success" icon="gift" title="Picked up. Enjoy it." />
    );
  }

  if (live) {
    return <Notice tone="warning">{statusForRequest(live).label}.</Notice>;
  }

  if (item.status === "reserved") return <Notice tone="warning">Chosen for another neighbor.</Notice>;
  if (item.status === "given") return <Notice tone="warning">This item has been given.</Notice>;

  if (asking) {
    return (
      <InterestForm
        item={item}
        needId={needId}
        onCancel={() => setAsking(false)}
        onSent={() => {
          setAsking(false);
          setJustSent(true);
        }}
      />
    );
  }

  return (
    <div className={styles.actions}>
      <Button variant="primary" size="lg" iconStart="heart" onClick={() => setAsking(true)} disabled={signedIn === undefined}>
        Ask the giver for this item
      </Button>
      <p className={styles.note}>Showing interest does not reserve the item.</p>
    </div>
  );
}
