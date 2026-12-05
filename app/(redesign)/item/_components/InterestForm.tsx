"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ayllo/Button";
import { Notice } from "@/components/ayllo/Card";
import { Checkbox } from "@/components/ayllo/Choice";
import { Field } from "@/components/ayllo/Field";
import { Input, Select, Textarea } from "@/components/ayllo/Input";
import { useToast } from "@/components/ayllo/Toast";
import { toApiError } from "@/lib/client/api";
import { limits } from "@/lib/client/categories";
import { firstName, needItem } from "@/lib/client/format";
import { refreshAfterChange, useMine, usePhoneProfile, useSession } from "@/lib/client/hooks";
import { sendInterest } from "@/lib/client/listings";
import { loginHref } from "@/lib/client/session";
import type { Listing } from "@/lib/client/types";
import { canUseCalls } from "@/lib/client/voice";

import styles from "./item.module.css";

/** The P3 spec keeps the note short: 280 characters, well under the server's 600. */
const MESSAGE_MAX = 280;

export interface InterestFormProps {
  item: Pick<Listing, "id" | "title" | "name" | "category">;
  /** The need this item was matched to, selected by default. */
  needId?: string;
  /** Called after the request was sent. */
  onSent?: () => void;
  onCancel?: () => void;
}

/**
 * "I'm interested", inline on the item and match pages: for which need, the first name the giver sees,
 * an optional note, and the call opt-in when calls are set up. Interest never reserves the item.
 */
export function InterestForm({ item, needId, onSent, onCancel }: InterestFormProps) {
  const router = useRouter();
  const pathname = usePathname() ?? "/matches";
  const toast = useToast();
  const { user } = useSession();
  const mine = useMine();
  const phone = usePhoneProfile();
  const giver = firstName(item.name);

  const openNeeds = (mine.data?.needs ?? []).filter((need) => need.status === "open");
  // null until the person picks: the default follows the data as it loads.
  const [pickedNeed, setNeed] = useState<string | null>(null);
  const [typedName, setName] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [callOptIn, setCallOptIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; message?: string }>({});

  const canCall = canUseCalls(phone.data, "recipient");
  const defaultNeed = openNeeds.find((entry) => entry.id === needId)?.id ?? openNeeds.find((entry) => entry.category === item.category)?.id ?? "new";
  const selectedNeed = pickedNeed && (pickedNeed === "new" || openNeeds.some((entry) => entry.id === pickedNeed)) ? pickedNeed : defaultNeed;
  const name = typedName ?? (user?.name ? firstName(user.name) : "");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cleanName = name.trim();
    const note = message.trim();
    const errors: typeof fieldErrors = {};
    if (!cleanName) errors.name = "Add the first name " + giver + " will see.";
    if (note && note.length < limits.messageMin) errors.message = "Write a few more words, or leave it empty.";
    setFieldErrors(errors);
    if (errors.name || errors.message) return;

    setBusy(true);
    setError(null);
    try {
      await sendInterest(item.id, {
        name: cleanName,
        message: note || "Hi " + giver + ", I would love the " + item.title.toLowerCase() + " if it is still available.",
        ...(selectedNeed === "new" ? { needId: "new", needTitle: "Looking for " + item.title } : { needId: selectedNeed }),
        callOptIn: canCall && callOptIn,
      });
      await refreshAfterChange();
      toast.success("Interest sent to " + giver + ".");
      onSent?.();
    } catch (cause) {
      const apiError = toApiError(cause);
      if (apiError.signIn) {
        router.push(loginHref(pathname));
        return;
      }
      setError(apiError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={styles.interest} onSubmit={submit} noValidate aria-labelledby="interest-title">
      <div className={styles.interestHead}>
        <h2 id="interest-title" className={styles.interestTitle}>
          Tell {giver} you&rsquo;re interested
        </h2>
        <p className={styles.muted}>{giver} sees your first name and your note. Never share an address or a phone number.</p>
      </div>

      <Field label="For which need?">
        <Select value={selectedNeed} onChange={(event) => setNeed(event.target.value)} disabled={mine.loading}>
          {openNeeds.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {capitalize(needItem(entry.title))}
            </option>
          ))}
          <option value="new">Something new: {item.title}</option>
        </Select>
      </Field>

      <Field label="Your first name" error={fieldErrors.name}>
        <Input value={name} maxLength={limits.name} autoComplete="given-name" onChange={(event) => setName(event.target.value)} />
      </Field>

      <Field label={"A note for " + giver} optional aside={message.length + " / " + MESSAGE_MAX} error={fieldErrors.message} hint="When you could pick it up, and why it helps.">
        <Textarea rows={3} value={message} maxLength={MESSAGE_MAX} placeholder="I can pick it up after class on Tuesday." onChange={(event) => setMessage(event.target.value)} />
      </Field>

      {canCall ? (
        <Checkbox
          label="Ayllo may call me about this item"
          description="Only for this item. You can pause calls any time in My corner."
          checked={callOptIn}
          onChange={(event) => setCallOptIn(event.target.checked)}
        />
      ) : null}

      {error ? (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      ) : null}

      <div className={styles.formActions}>
        <Button type="submit" variant="primary" loading={busy} iconStart="send">
          Send my interest
        </Button>
        {onCancel ? (
          <Button variant="quiet" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        ) : null}
      </div>
      <p className={styles.note}>Showing interest does not reserve the item. {giver} chooses one neighbor.</p>
    </form>
  );
}

function capitalize(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}
