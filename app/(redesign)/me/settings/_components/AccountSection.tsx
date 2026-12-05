"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { Card, Notice } from "@/components/ayllo/Card";
import { Section } from "@/components/ayllo/Page";
import { signOutAndReset, useSession } from "@/lib/client/hooks";

import styles from "./settings.module.css";
import { useErrorMessage } from "./useErrorMessage";

/** The account email and "Sign out". */
export function AccountSection() {
  const { user } = useSession();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    setBusy(true);
    setError(null);
    try {
      await signOutAndReset();
      router.push(routes.home);
    } catch (failure) {
      setError(errorMessage(failure, "You could not be signed out. Please try again."));
      setBusy(false);
    }
  }

  return (
    <Section title="Account" headingLevel={3}>
      <Card as="div" className={styles.card}>
        <div className={styles.stack}>
          <dl className={styles.facts}>
            <div>
              <dt className={styles.meta}>First name</dt>
              <dd>{user?.name || "Neighbor"}</dd>
            </div>
            <div>
              <dt className={styles.meta}>Email</dt>
              <dd className={styles.email}>{user?.email || "No email on this account"}</dd>
            </div>
          </dl>
          {error ? (
            <Notice tone="danger" role="alert">
              {error}
            </Notice>
          ) : null}
          <div className={styles.actions}>
            <Button variant="quiet" iconStart="logout" loading={busy} onClick={signOut}>
              Sign out
            </Button>
          </div>
        </div>
      </Card>
    </Section>
  );
}
