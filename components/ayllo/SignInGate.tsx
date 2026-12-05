"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { useSession } from "@/lib/client/hooks";
import { loginHref } from "@/lib/client/session";

import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import type { IconName } from "./Icon";
import { Skeleton, SkeletonGroup } from "./Skeleton";

export interface SignInGateProps {
  /** Shown only to a signed-in person. */
  children: ReactNode;
  /** What the signed-out person reads: "Sign in to see your matches". */
  title?: string;
  description?: ReactNode;
  icon?: IconName;
  /** Where to come back to after sign-in. Defaults to the current page. */
  next?: string;
  /** What to show while the session loads. Defaults to a few skeleton lines. */
  fallback?: ReactNode;
}

/**
 * Wrap the content of a page that needs an account. While the session loads it shows a skeleton,
 * signed out it explains why and offers "Sign in", signed in it renders the children.
 */
export function SignInGate({ children, title = "Sign in to continue", description = "Your matches, items and settings are private to your account.", icon = "user", next, fallback }: SignInGateProps) {
  const pathname = usePathname() ?? "/matches";
  const { user, session, error, refresh } = useSession();

  if (user === undefined) {
    return (
      fallback ?? (
        <SkeletonGroup label="Loading your account">
          <Skeleton variant="text" width="40%" />
          <Skeleton variant="block" height="var(--space-12)" />
          <Skeleton variant="block" height="var(--space-12)" />
        </SkeletonGroup>
      )
    );
  }

  // The session request itself failed (network, server): say so, do not pretend the person is signed out.
  if (error && !session) {
    return (
      <EmptyState
        icon="alert"
        tone="error"
        title="We couldn't reach Ayllo"
        description="Check your connection and try again."
        actions={
          <Button variant="primary" onClick={() => void refresh()}>
            Try again
          </Button>
        }
      />
    );
  }

  if (user === null) {
    return (
      <EmptyState
        icon={icon}
        title={title}
        description={description}
        actions={
          <Button href={loginHref(next ?? pathname)} variant="primary">
            Sign in
          </Button>
        }
      />
    );
  }

  return <>{children}</>;
}
