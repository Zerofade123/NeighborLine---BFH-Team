"use client";

import { useState } from "react";

import { Avatar } from "@/components/ayllo/Avatar";
import { Button } from "@/components/ayllo/Button";
import { Card, Notice } from "@/components/ayllo/Card";
import { EmptyState } from "@/components/ayllo/EmptyState";
import { Section } from "@/components/ayllo/Page";
import { useToast } from "@/components/ayllo/Toast";
import { firstName, relativeTime } from "@/lib/client/format";
import { refreshAfterChange, useBlocks } from "@/lib/client/hooks";
import { unblockUser } from "@/lib/client/safety";
import type { Block } from "@/lib/client/types";

import { SectionError, SectionLoading } from "./SectionState";
import styles from "./settings.module.css";
import { useErrorMessage } from "./useErrorMessage";

/** People the person blocked, with "Unblock". */
export function BlockedSection() {
  const blocks = useBlocks();

  return (
    <Section title="Blocked neighbors" headingLevel={3} description="While signed in, you and a blocked neighbor don't see each other's posts or requests.">
      {blocks.data?.length ? (
        <Card as="div" className={styles.card}>
          <ul className={styles.rows}>
            {blocks.data.map((block) => (
              <BlockRow key={block.id} block={block} onUnblocked={blocks.refresh} />
            ))}
          </ul>
        </Card>
      ) : blocks.data ? (
        <EmptyState compact headingLevel={3} icon="shield" title="You haven't blocked anyone" description="You can block someone from the menu of any item or request." />
      ) : blocks.error ? (
        <SectionError title="Your blocked list didn't load" message={blocks.error.message} onRetry={blocks.refresh} />
      ) : (
        <Card as="div" className={styles.card}>
          <SectionLoading label="Loading your blocked list" rows={1} />
        </Card>
      )}
    </Section>
  );
}

function BlockRow({ block, onUnblocked }: { block: Block; onUnblocked: () => Promise<void> }) {
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = firstName(block.label);

  async function unblock() {
    setBusy(true);
    setError(null);
    try {
      await unblockUser(block.id);
      toast.success("Unblocked " + name + ".");
      await Promise.all([onUnblocked(), refreshAfterChange()]);
    } catch (failure) {
      setError(errorMessage(failure, name + " could not be unblocked. Please try again."));
      setBusy(false);
    }
  }

  return (
    <li className={styles.row}>
      <Avatar name={name} />
      <div className={styles.rowMain}>
        <span className={styles.rowTitle}>{name}</span>
        <span className={styles.meta}>Blocked {relativeTime(block.created_at)}</span>
        {error ? (
          <Notice tone="danger" role="alert">
            {error}
          </Notice>
        ) : null}
      </div>
      <Button size="sm" loading={busy} onClick={unblock} aria-label={"Unblock " + name}>
        Unblock
      </Button>
    </li>
  );
}
