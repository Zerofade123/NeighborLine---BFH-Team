"use client";
/*
  The top of every P5 page under /me: the sign-in gate, the "My activity" header with My area,
  and the My items / My needs / Settings navigation with its counts.
  Not a layout file on purpose: /me/settings (P6) renders its own header and MeNav.
*/
import type { ReactNode } from "react";

import { Button } from "@/components/ayllo/Button";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { PageHeader } from "@/components/ayllo/Page";
import { SignInGate } from "@/components/ayllo/SignInGate";
import { Skeleton, SkeletonGroup } from "@/components/ayllo/Skeleton";
import { MeNav } from "@/components/ayllo/SubNav";
import { useMine, useSession } from "@/lib/client/hooks";
import { areaLine } from "@/lib/client/format";
import { loginHref } from "@/lib/client/session";

import { errorText, meCounts, needsSignIn } from "./shared";
import styles from "./me.module.css";

export interface MeFrameProps {
  /** Header actions: one primary at most. */
  actions?: ReactNode;
  children: ReactNode;
}

export function MeFrame({ actions, children }: MeFrameProps) {
  return (
    <SignInGate title="Sign in to see My activity" description="Your items, your needs and your settings are private to your account." fallback={<FrameSkeleton />}>
      <MeHeader actions={actions} />
      {children}
    </SignInGate>
  );
}

function MeHeader({ actions }: { actions?: ReactNode }) {
  const { user } = useSession();
  const { data } = useMine();
  const counts = meCounts(data);
  const area = areaLine(user);
  return (
    <>
      <PageHeader
        title="My activity"
        description={area ? "My area: " + area : "Set your CUNY campus or neighborhood in Settings so Ayllo can match nearby."}
        actions={actions}
        className={styles.header}
      />
      <MeNav waitingRequests={counts.waitingRequests} openNeeds={counts.openNeeds} className={styles.nav} />
    </>
  );
}

function FrameSkeleton() {
  return (
    <SkeletonGroup label="Loading My activity">
      <div className={styles.skeletonHeader}>
        <Skeleton width="12ch" height="var(--space-5)" />
        <Skeleton width="30ch" />
      </div>
      <ListSkeleton />
    </SkeletonGroup>
  );
}

/** Rows shaped like the cards of My items and My needs. */
export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className={styles.skeletonList} aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={styles.skeletonRow}>
          <Skeleton variant="block" ratio="1 / 1" className={styles.skeletonThumb} />
          <div className={styles.skeletonLines}>
            <Skeleton width="60%" />
            <Skeleton width="40%" />
            <Skeleton width="80%" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A failed load: "Try again", or "Sign in" when the session ended. */
export function LoadError({ error, onRetry, next }: { error: unknown; onRetry: () => void; next: string }) {
  const signIn = needsSignIn(error);
  return (
    <EmptyState
      tone="error"
      title={signIn ? "Your session ended" : "My activity didn't load"}
      description={signIn ? "Sign in again to see your items and needs." : errorText(error)}
      actions={
        signIn ? (
          <Button variant="primary" href={loginHref(next)}>
            Sign in
          </Button>
        ) : (
          <Button variant="primary" iconStart="refresh" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    />
  );
}
