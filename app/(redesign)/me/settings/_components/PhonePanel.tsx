"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { Notice } from "@/components/ayllo/Card";
import { Checkbox, Toggle } from "@/components/ayllo/Choice";
import { Dialog } from "@/components/ayllo/Dialog";
import { Field } from "@/components/ayllo/Field";
import { Icon } from "@/components/ayllo/Icon";
import { Input } from "@/components/ayllo/Input";
import { useToast } from "@/components/ayllo/Toast";
import { firstName as firstNameOf } from "@/lib/client/format";
import type { PhonePreferencesPayload, PhoneProfileResult } from "@/lib/client/types";
import { checkVerification, removePhoneNumber, savePhonePreferences, startVerification } from "@/lib/client/voice";

import styles from "./settings.module.css";
import { useErrorMessage } from "./useErrorMessage";

export type PhoneStage = "off" | "start" | "code" | "verified";

/** Which step of the phone setup to show for a profile. */
export function phoneStage(result: PhoneProfileResult, wantsNewNumber = false): PhoneStage {
  const { config, profile } = result;
  if (profile.verified && !wantsNewNumber) return "verified";
  if (!config.verificationReady) return profile.verified ? "verified" : "off";
  if (profile.hasPending && !wantsNewNumber) return "code";
  return "start";
}

export interface PhonePanelProps {
  result: PhoneProfileResult;
  /** The account's first name, used when the phone profile has none yet. */
  accountName: string;
  /** Reload the phone profile after a change. */
  onChanged: () => Promise<void>;
  /** Static preview: nothing is sent, buttons do nothing. Never texts or calls. */
  preview?: boolean;
}

/** The four states of phone introductions: service off, add a number, enter the code, verified. */
export function PhonePanel({ result, accountName, onChanged, preview = false }: PhonePanelProps) {
  const [wantsNewNumber, setWantsNewNumber] = useState(false);
  const stage = phoneStage(result, wantsNewNumber);

  if (stage === "off") {
    return (
      <Notice
        tone="info"
        icon="phone"
        title="Phone verification is unavailable right now"
        action={
          <Button href={routes.matches} variant="quiet" size="sm" iconEnd="arrow">
            Go to my matches
          </Button>
        }
      >
        You do not need a phone number to use Ayllo. Matches and pickup plans remain available in My activity. You can add a number when verification is available.
      </Notice>
    );
  }
  if (stage === "verified") return <VerifiedPhone result={result} accountName={accountName} onChanged={onChanged} preview={preview} />;
  if (stage === "code")
    return <CodeForm result={result} onChanged={onChanged} onUseAnother={() => setWantsNewNumber(true)} preview={preview} />;
  return (
    <NumberForm
      result={result}
      accountName={accountName}
      preview={preview}
      onCancel={result.profile.hasPending || result.profile.verified ? () => setWantsNewNumber(false) : undefined}
      onChanged={async () => {
        setWantsNewNumber(false);
        await onChanged();
      }}
    />
  );
}

function NumberForm({ result, accountName, onChanged, onCancel, preview }: PhonePanelProps & { onCancel?: () => void }) {
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [name, setName] = useState(result.profile.firstName || firstNameOf(accountName));
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; phone?: string; consent?: string; form?: string }>({});

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (preview) return;
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Add the first name Ayllo should use on the phone.";
    if (phone.replace(/\D/g, "").length < 10) next.phone = "Enter your number with the country code, such as +1 212 555 0123.";
    if (!consent) next.consent = "Tick the box so Ayllo can check this number.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSending(true);
    try {
      const answer = await startVerification({ firstName: name.trim(), phone: phone.trim() });
      if (answer.verified) toast.success("Your number is confirmed. Calls stay paused until you turn them on.");
      else toast.success("Code sent to " + (answer.phoneMasked || "your phone") + ".");
      await onChanged();
    } catch (failure) {
      setErrors({ form: errorMessage(failure, "The code could not be sent. Please try again in a moment.") });
    } finally {
      setSending(false);
    }
  }

  return (
    <form className={styles.stack} onSubmit={onSubmit} noValidate>
      {result.config.demoVerification ? (
        <Notice tone="info" title="Demo version">
          Only the team&apos;s test numbers are accepted here, and they are confirmed without a text message.
        </Notice>
      ) : null}
      <Field label="First name" hint="What Ayllo calls you on the phone." error={errors.name} required>
        <Input value={name} onChange={(event) => setName(event.target.value)} autoComplete="given-name" maxLength={50} name="firstName" />
      </Field>
      <Field label="Phone number" hint="With the country code. Neighbors never see it." error={errors.phone} required>
        <Input
          type="tel"
          iconStart="phone"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          autoComplete="tel"
          inputMode="tel"
          placeholder="+1 212 555 0123"
          name="phone"
        />
      </Field>
      <div>
        <Checkbox
          label={result.config.demoVerification ? "Verify my agreed test number" : "Text me a code to check this number"}
          description={result.config.demoVerification ? "No text message is sent in this demo. Calls remain paused." : "One text message. Ayllo never calls you unless you turn calls on."}
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          aria-invalid={errors.consent ? true : undefined}
        />
        {errors.consent ? (
          <p className={styles.inlineError} role="alert">
            <Icon name="alert" size="sm" />
            <span>{errors.consent}</span>
          </p>
        ) : null}
      </div>
      {errors.form ? (
        <Notice tone="danger" role="alert">
          {errors.form}
        </Notice>
      ) : null}
      <div className={styles.actions}>
        <Button type="submit" variant="primary" loading={sending}>
          {result.config.demoVerification ? "Verify test number" : "Send code"}
        </Button>
        {onCancel ? (
          <Button type="button" variant="quiet" onClick={onCancel} disabled={sending}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function CodeForm({ result, onChanged, onUseAnother, preview }: Omit<PhonePanelProps, "accountName"> & { onUseAnother: () => void }) {
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!preview) inputRef.current?.focus();
  }, [preview]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (preview) return;
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6 digits from the text message.");
      return;
    }
    setError(null);
    setChecking(true);
    try {
      const answer = await checkVerification(code);
      toast.success(answer.message || "Phone verified.");
      await onChanged();
    } catch (failure) {
      setError(errorMessage(failure, "That code didn't work. Check it and try again."));
    } finally {
      setChecking(false);
    }
  }

  const sentTo = result.profile.pendingMasked || "your phone";
  return (
    <form className={styles.stack} onSubmit={onSubmit} noValidate>
      <p className={styles.lead}>
        We sent a 6-digit code to <strong className={styles.number}>{sentTo}</strong>.
      </p>
      <Field label="Code from the text message" hint="The code expires after a few minutes." error={error} required>
        <Input
          ref={inputRef}
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          placeholder="123456"
          className={styles.code}
          name="code"
        />
      </Field>
      <div className={styles.actions}>
        <Button type="submit" variant="primary" loading={checking}>
          Check code
        </Button>
        <Button type="button" variant="quiet" onClick={onUseAnother} disabled={checking}>
          Use another number
        </Button>
      </div>
    </form>
  );
}

type Preference = "recipientConsent" | "giverConsent" | "paused";

function VerifiedPhone({ result, accountName, onChanged, preview }: PhonePanelProps) {
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const { profile, config } = result;
  const [pendingPrefs, setPrefs] = useState<Pick<PhonePreferencesPayload, "recipientConsent" | "giverConsent" | "paused"> | null>(null);
  const prefs = pendingPrefs ?? { recipientConsent: profile.recipientConsent, giverConsent: profile.giverConsent, paused: profile.paused };
  const [saving, setSaving] = useState<Preference | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  async function change(key: Preference, value: boolean) {
    if (preview) return;
    const previous = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setSaving(key);
    setSaved(false);
    setError(null);
    const payload: PhonePreferencesPayload = { firstName: profile.firstName || firstNameOf(accountName), ...next };
    try {
      await savePhonePreferences(payload);
      setSaved(true);
      await onChanged();
      setPrefs(null);
    } catch (failure) {
      setPrefs(previous);
      setError(errorMessage(failure, "That setting could not be saved. Please try again."));
    } finally {
      setSaving(null);
    }
  }

  async function remove() {
    if (preview) return;
    setRemoving(true);
    setRemoveError(null);
    try {
      await removePhoneNumber();
      setConfirmRemove(false);
      toast.success("Your number is removed. Ayllo won't call you.");
      await onChanged();
    } catch (failure) {
      setRemoveError(errorMessage(failure, "Your number could not be removed. Please try again."));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className={styles.stack}>
      <div className={styles.numberRow}>
        <span className={styles.numberIcon} aria-hidden="true">
          <Icon name="phone" />
        </span>
        <div className={styles.numberText}>
          <span className={styles.number}>{profile.phoneMasked || "Your number"}</span>
          <span className={styles.meta}>
            <Icon name="check" size="sm" /> Verified
          </span>
        </div>
      </div>

      {!config.enabled ? (
        <Notice tone="info">{config.message || "Automated calls are still off. Your choices are saved for when they start."}</Notice>
      ) : null}

      <div className={styles.toggles} aria-busy={saving ? true : undefined}>
        <Toggle
          label="Pause all phone calls"
          description="This overrides the choices below. Unpause only when you are ready for phone introductions."
          checked={prefs.paused}
          disabled={!!saving || (!config.enabled && prefs.paused)}
          onChange={(event) => change("paused", event.target.checked)}
        />
        <p className={styles.meta} role="status">
          {!config.enabled ? "Phone introductions are unavailable. Your choices below are saved for later."
            : prefs.paused ? "All calls are paused. Your choices below stay saved without starting a call."
            : !prefs.recipientConsent && !prefs.giverConsent ? "No call purpose is selected, so Ayllo will not call."
            : "Phone introductions are allowed only for the purposes you select below."}
        </p>
        <Toggle
          label="Call me when Ayllo finds a match for me"
          description="Ayllo asks if you want the item, then connects you with the giver."
          checked={prefs.recipientConsent}
          disabled={!!saving}
          onChange={(event) => change("recipientConsent", event.target.checked)}
        />
        <Toggle
          label="Call neighbors about items I give"
          description="Ayllo may call a neighbor who asked for your item and connect you."
          checked={prefs.giverConsent}
          disabled={!!saving}
          onChange={(event) => change("giverConsent", event.target.checked)}
        />
      </div>

      {error ? (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      ) : null}

      <div className={styles.actions}>
        <Button variant="quiet" tone="danger" size="sm" iconStart="close" onClick={() => setConfirmRemove(true)}>
          Remove my number
        </Button>
        <p className={styles.saveState} aria-live="polite">
          {saving ? "Saving…" : saved ? "Saved." : ""}
        </p>
      </div>

      <Dialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        dismissible={!removing}
        title="Remove your number?"
        description="Ayllo deletes your number and stops every call. You can add it again later."
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirmRemove(false)} disabled={removing}>
              Keep it
            </Button>
            <Button variant="primary" tone="danger" loading={removing} onClick={remove}>
              Remove my number
            </Button>
          </>
        }
      >
        {removeError ? (
          <Notice tone="danger" role="alert">
            {removeError}
          </Notice>
        ) : null}
      </Dialog>
    </div>
  );
}
