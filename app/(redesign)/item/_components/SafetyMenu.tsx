"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ayllo/Button";
import { Notice } from "@/components/ayllo/Card";
import { RadioPills } from "@/components/ayllo/Choice";
import { Dialog } from "@/components/ayllo/Dialog";
import { Field } from "@/components/ayllo/Field";
import { Textarea } from "@/components/ayllo/Input";
import { Menu } from "@/components/ayllo/Menu";
import { useToast } from "@/components/ayllo/Toast";
import { toApiError } from "@/lib/client/api";
import { limits, reportReasons } from "@/lib/client/categories";
import { firstName } from "@/lib/client/format";
import { refreshAfterChange } from "@/lib/client/hooks";
import { blockUser, reportTarget } from "@/lib/client/safety";
import { loginHref } from "@/lib/client/session";
import type { Listing, ReportReason } from "@/lib/client/types";

import styles from "./item.module.css";

export interface SafetyMenuProps {
  item: Pick<Listing, "id" | "name" | "title">;
  /** Where to go after a block: the board from an item, the inbox from a match. */
  afterBlock: string;
  /** Path to come back to after signing in. */
  returnTo: string;
}

/** The quiet overflow menu of an item or a match: Report and Block, each confirmed in a short dialog. */
export function SafetyMenu({ item, afterBlock, returnTo }: SafetyMenuProps) {
  const router = useRouter();
  const toast = useToast();
  const giver = firstName(item.name);
  const [open, setOpen] = useState<"report" | "block" | null>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    if (busy) return;
    setOpen(null);
    setError(null);
  }

  function failed(cause: unknown) {
    const apiError = toApiError(cause);
    if (apiError.signIn) {
      router.push(loginHref(returnTo));
      return;
    }
    setError(apiError.message);
  }

  async function sendReport() {
    if (!reason) {
      setError("Choose what is wrong.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await reportTarget({ targetType: "listing", targetId: item.id, reason, details });
      setBusy(false);
      setOpen(null);
      setReason(null);
      setDetails("");
      toast.success("Thanks. We'll review it.");
    } catch (cause) {
      setBusy(false);
      failed(cause);
    }
  }

  async function block() {
    setBusy(true);
    setError(null);
    try {
      await blockUser({ targetType: "listing", targetId: item.id });
      await refreshAfterChange();
      setBusy(false);
      setOpen(null);
      toast.success(giver + " is blocked.");
      router.push(afterBlock);
    } catch (cause) {
      setBusy(false);
      failed(cause);
    }
  }

  return (
    <>
      <Menu
        label="More actions"
        items={[
          { id: "report", label: "Report", icon: "flag", onSelect: () => setOpen("report") },
          { id: "block", label: "Block " + giver, icon: "ban", tone: "danger", onSelect: () => setOpen("block") },
        ]}
      />

      <Dialog
        open={open === "report"}
        onClose={close}
        dismissible={!busy}
        title="Report this item"
        description="Reports are private. The Ayllo team reads every one."
        actions={
          <>
            <Button variant="quiet" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" onClick={sendReport} loading={busy}>
              Send report
            </Button>
          </>
        }
      >
        <div className={styles.dialogBody}>
          <RadioPills legend="What is wrong?" name="report-reason" options={reportReasons.map((entry) => ({ value: entry.id, label: entry.label }))} value={reason} onChange={setReason} />
          <Field label="Details" optional aside={details.length + " / " + limits.reportDetails}>
            <Textarea rows={3} value={details} maxLength={limits.reportDetails} onChange={(event) => setDetails(event.target.value)} />
          </Field>
          {error ? (
            <Notice tone="danger" role="alert">
              {error}
            </Notice>
          ) : null}
        </div>
      </Dialog>

      <Dialog
        open={open === "block"}
        onClose={close}
        dismissible={!busy}
        title={"Block " + giver + "?"}
        description="You won't see each other's posts or requests."
        actions={
          <>
            <Button variant="quiet" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" tone="danger" onClick={block} loading={busy}>
              Block
            </Button>
          </>
        }
      >
        {error ? (
          <Notice tone="danger" role="alert">
            {error}
          </Notice>
        ) : null}
      </Dialog>
    </>
  );
}
