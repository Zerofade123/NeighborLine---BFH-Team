"use client";
/* One of my needs: status, details as chips, and what I can do with it. */
import { useState } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { Card, Notice } from "@/components/ayllo/Card";
import { Toggle } from "@/components/ayllo/Choice";
import { Chip } from "@/components/ayllo/Chip";
import { Dialog } from "@/components/ayllo/Dialog";
import { StatusLine } from "@/components/ayllo/StatusLine";
import { NextStep } from "@/components/ayllo/NextStep";
import { useToast } from "@/components/ayllo/Toast";
import { attributeKeys, attributeLabels, categoryLabel } from "@/lib/client/categories";
import { needItem } from "@/lib/client/format";
import { refreshAfterChange, usePhoneProfile } from "@/lib/client/hooks";
import { cancelNeed, markNeedFulfilled, reopenNeed, setNeedCalls } from "@/lib/client/needs";
import { statusForNeed } from "@/lib/client/status";
import type { Match, Need, RequestView } from "@/lib/client/types";
import { canUseCalls } from "@/lib/client/voice";

import styles from "./NeedCard.module.css";
import { NeedEditForm } from "./NeedEditForm";
import { compactStatus, errorText, isActiveNeed, needHeading } from "./shared";

type Busy = "fulfilled" | "cancel" | "reopen" | "calls" | null;

export function NeedCard({ need, matches, requests }: { need: Need; matches: Match[]; requests: RequestView[] }) {
  const toast = useToast();
  const { data: phone } = usePhoneProfile();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [stopOpen, setStopOpen] = useState(false);

  const status = statusForNeed(need, { matches, requests });
  const active = isActiveNeed(need);
  const item = needItem(need.title) || need.title;
  const matchCount = matches.filter((match) => match.needId === need.id).length;
  const chips = attributeKeys
    .map((key) => ({ key, value: String(need.attributes?.[key] ?? "").trim() }))
    .filter((entry) => entry.value);
  const description = need.description.trim();
  const showDescription = description && description.toLowerCase() !== need.title.trim().toLowerCase();

  async function run(kind: Exclude<Busy, null>, action: () => Promise<unknown>, done: string): Promise<boolean> {
    setBusy(kind);
    setFailure(null);
    try {
      await action();
      await refreshAfterChange();
      toast.success(done);
      return true;
    } catch (error) {
      setFailure(errorText(error));
      return false;
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card as="article" padding="lg" className={active ? styles.card : styles.closed}>
      <div className={styles.head}>
        <h3 className={styles.title}>{needHeading(need.title)}</h3>
        <p className={styles.meta}>
          {categoryLabel(need.category)}
          {need.area ? " · " + need.area : ""}
        </p>
      </div>

      <StatusLine variant="compact" {...compactStatus(status)} />
      <NextStep status={status} role="recipient" />

      {showDescription ? <p className={styles.description}>{description}</p> : null}

      {chips.length ? (
        <ul className={styles.chips} aria-label="Details">
          {chips.map((chip) => (
            <li key={chip.key}>
              <Chip label={attributeLabels[chip.key]} value={chip.value} />
            </li>
          ))}
        </ul>
      ) : null}

      {failure ? (
        <Notice tone="danger" role="alert">
          {failure}
        </Notice>
      ) : null}

      {editing ? (
        <NeedEditForm
          need={need}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            toast.success("Saved. Ayllo is checking for matches again.");
          }}
        />
      ) : active ? (
        <div className={styles.actions}>
          <Button href={need.status === "reserved" ? "#sent-requests" : matchCount ? routes.match(matches.find((match) => match.needId === need.id)!.id) : routes.matches} variant="secondary" size="sm" iconEnd="chevronRight">
            {need.status === "reserved" ? "View pickup progress" : matchCount ? "Review " + (matchCount === 1 ? "1 match" : matchCount + " matches") : "Check matches"}
          </Button>
          {need.status === "open" ? (
            <Button variant="quiet" size="sm" iconStart="edit" onClick={() => setEditing(true)} disabled={!!busy}>
              Edit details
            </Button>
          ) : null}
          <Button
            variant="quiet"
            size="sm"
            iconStart="check"
            loading={busy === "fulfilled"}
            disabled={!!busy && busy !== "fulfilled"}
            onClick={() => void run("fulfilled", () => markNeedFulfilled(need.id), "Glad you found it. Ayllo stops looking for the " + item + ".")}
          >
            I got this elsewhere
          </Button>
          <Button variant="quiet" size="sm" iconStart="stop" disabled={!!busy} onClick={() => setStopOpen(true)}>
            Stop looking
          </Button>
        </div>
      ) : (
        <div className={styles.actions}>
          <Button
            variant="secondary"
            size="sm"
            iconStart="refresh"
            loading={busy === "reopen"}
            onClick={() => void run("reopen", () => reopenNeed(need.id), "Ayllo is looking for the " + item + " again.")}
          >
            Ask again
          </Button>
        </div>
      )}

      {active && !editing && canUseCalls(phone, "recipient") ? (
        <Toggle
          className={styles.toggle}
          label="Ayllo may call me when it finds a match"
          description="Phone optional. Calls only if you opt in."
          checked={need.callOptIn}
          disabled={!!busy}
          onChange={(event) => {
            const enabled = event.target.checked;
            void run("calls", () => setNeedCalls(need.id, enabled, { area: need.area, description: need.description }), enabled ? "Calls on for this need." : "Calls off for this need.");
          }}
        />
      ) : null}

      <Dialog
        open={stopOpen}
        onClose={() => {
          if (busy !== "cancel") setStopOpen(false);
        }}
        dismissible={busy !== "cancel"}
        title={"Stop looking for the " + item + "?"}
        description="Ayllo stops watching new posts for it. You can ask again later."
        actions={
          <>
            <Button variant="secondary" disabled={busy === "cancel"} onClick={() => setStopOpen(false)}>
              Keep looking
            </Button>
            <Button
              variant="primary"
              tone="danger"
              loading={busy === "cancel"}
              onClick={async () => {
                const ok = await run("cancel", () => cancelNeed(need.id), "Stopped. Ayllo won't look for the " + item + " anymore.");
                if (ok) setStopOpen(false);
              }}
            >
              Stop looking
            </Button>
          </>
        }
      >
        {failure && stopOpen ? (
          <Notice tone="danger" role="alert">
            {failure}
          </Notice>
        ) : null}
      </Dialog>
    </Card>
  );
}
