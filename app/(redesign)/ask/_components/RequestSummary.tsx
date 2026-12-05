"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { Notice } from "@/components/ayllo/Card";
import { Checkbox } from "@/components/ayllo/Choice";
import { Field } from "@/components/ayllo/Field";
import { Icon, type IconName } from "@/components/ayllo/Icon";
import { Input, Select, Textarea } from "@/components/ayllo/Input";
import { useToast } from "@/components/ayllo/Toast";
import { cx } from "@/components/ayllo/cx";
import { toApiError } from "@/lib/client/api";
import { allowedInsteadCopy, categories, categoryIcon, categoryLabel } from "@/lib/client/categories";
import { refreshAfterChange, usePhoneProfile, useSession } from "@/lib/client/hooks";
import { createListing } from "@/lib/client/listings";
import { loginHref } from "@/lib/client/session";
import { canUseCalls } from "@/lib/client/voice";
import { DEFAULT_PICKUP, toListingPayload, type RequestDraft } from "@/lib/client/talk/draft";

import { PlaceInput } from "./PlaceInput";
import styles from "./RequestSummary.module.css";
import { categoryFor, draftFrom, fieldMax, isCategory, saveHandoff, titleFor, validateFields, type FieldErrors, type FieldKey, type RequestFields } from "./requestFields";

export interface RequestSummaryProps {
  fields: RequestFields;
  onChange: (fields: RequestFields) => void;
  /** "guided" after a conversation, "typed" from the form. */
  entryMode: RequestDraft["requestEntryMode"];
  /** A note above the card, e.g. why a conversation ended early. */
  note?: string | null;
  /** A secondary action next to "Post my request": "Keep talking", "Back to the form". */
  secondary?: ReactNode;
  /** Move focus to the heading when the summary appears. */
  autoFocus?: boolean;
}

interface Row {
  key: FieldKey;
  label: string;
  icon: IconName;
  value: string;
  empty: string;
}

type PublishProblem = { kind: "banned" | "failed" | "signIn"; message: string } | null;

const BANNED = /can[’']t be (?:used|requested)|not allowed|weapons|banned/i;

/**
 * The editable summary that ends both ways of asking. Every row has its own "Edit",
 * and nothing is posted without the confirmation checkbox and the "Post my request" button.
 */
export function RequestSummary({ fields, onChange, entryMode, note, secondary, autoFocus = false }: RequestSummaryProps) {
  const router = useRouter();
  const toast = useToast();
  const { user } = useSession();
  const phone = usePhoneProfile();
  const callsAllowed = canUseCalls(phone.data, "recipient");
  const [callOptIn, setCallOptIn] = useState(false);
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const problemRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<Set<FieldKey>>(() => new Set());
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirmed, setConfirmed] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [problem, setProblem] = useState<PublishProblem>(null);

  useEffect(() => {
    if (autoFocus) heading.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (problem) problemRef.current?.focus();
  }, [problem]);

  const category = categoryFor(fields);
  const title = titleFor(fields);
  const rows: Row[] = [
    { key: "item", label: "Item", icon: "search", value: fields.item.trim(), empty: "Not said yet" },
    { key: "category", label: "Category", icon: categoryIcon(category), value: fields.item.trim() || fields.category ? categoryLabel(category) : "", empty: "Follows the item" },
    { key: "details", label: "Details", icon: "info", value: fields.details.trim(), empty: "None" },
    { key: "pickup", label: "Pickup", icon: "calendar", value: fields.pickup.trim(), empty: DEFAULT_PICKUP },
    { key: "area", label: "Near", icon: "pin", value: fields.area.trim(), empty: "Not set yet" },
    { key: "name", label: "First name", icon: "user", value: fields.name.trim(), empty: "Not said yet" },
  ];

  function update(key: FieldKey, value: string) {
    if (key === "category") onChange({ ...fields, category: isCategory(value) ? value : "" });
    else onChange({ ...fields, [key]: value });
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
    setProblem(null);
  }

  function toggle(key: FieldKey, value: boolean) {
    setOpen((current) => {
      const next = new Set(current);
      if (value) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  function done(key: FieldKey) {
    const error = validateFields(fields)[key];
    if (error) {
      setErrors((current) => ({ ...current, [key]: error }));
      return;
    }
    toggle(key, false);
    window.requestAnimationFrame(() => document.getElementById(headingId + "-edit-" + key)?.focus());
  }

  async function publish() {
    const found = validateFields(fields);
    const keys = Object.keys(found).filter((key) => found[key as FieldKey]) as FieldKey[];
    if (keys.length) {
      setErrors(found);
      setOpen((current) => new Set([...current, ...keys]));
      focusControl(headingId + "-control-" + keys[0]);
      return;
    }
    if (!confirmed) {
      setConfirmError("Tick the box to confirm this is what you need.");
      return;
    }
    const result = draftFrom(fields, entryMode);
    if (!result.draft) {
      setProblem({ kind: "failed", message: result.error });
      return;
    }
    setPublishing(true);
    setProblem(null);
    try {
      await createListing({ ...toListingPayload(result.draft), callOptIn: callsAllowed && callOptIn });
      void refreshAfterChange();
      toast.success("Your need is posted. Track it in My activity and review suggestions in Matches.");
      router.push(routes.needs);
    } catch (error) {
      const failure = toApiError(error);
      setPublishing(false);
      if (failure.signIn) {
        saveHandoff(fields);
        setProblem({ kind: "signIn", message: "Your session ended. Sign in again and your request will be waiting." });
      } else if (failure.status === 400 && BANNED.test(failure.message)) {
        setProblem({ kind: "banned", message: failure.message });
      } else {
        setProblem({ kind: "failed", message: failure.message });
      }
    }
  }

  function signInToPost() {
    saveHandoff(fields);
    router.push(loginHref(routes.ask));
  }

  return (
    <section className={styles.summary} aria-labelledby={headingId}>
      <header className={styles.head}>
        <p className={styles.eyebrow}>Check your request</p>
        <h2 id={headingId} ref={heading} tabIndex={-1} className={styles.heading}>
          {title || "Your request"}
        </h2>
        <p className={styles.lead}>This is what neighbors will see. Edit anything, then post it when it looks right.</p>
      </header>

      {note ? (
        <Notice tone="info" className={styles.note}>
          {note}
        </Notice>
      ) : null}

      <div className={styles.card}>
        <dl className={styles.rows}>
          {rows.map((row) => {
            const editing = open.has(row.key);
            const controlId = headingId + "-control-" + row.key;
            return (
              <div key={row.key} className={cx(styles.row, editing && styles.editing, errors[row.key] && !editing && styles.invalid)}>
                <dt className={styles.term}>
                  <span className={cx(styles.mark, row.value && styles.markFilled)} aria-hidden="true">
                    <Icon name={row.value ? "check" : row.icon} size="sm" />
                  </span>
                  {row.label}
                </dt>
                <dd className={styles.value}>
                  {editing ? (
                    <div className={styles.editor} id={controlId}>
                      <Editor field={row.key} fields={fields} error={errors[row.key]} onChange={update} onDone={() => done(row.key)} />
                      <Button size="sm" variant="secondary" onClick={() => done(row.key)} className={styles.doneButton}>
                        Done
                      </Button>
                    </div>
                  ) : (
                    <div className={styles.display}>
                      <span className={cx(styles.text, !row.value && styles.waiting)}>{row.value || row.empty}</span>
                      <Button
                        id={headingId + "-edit-" + row.key}
                        size="sm"
                        variant="quiet"
                        iconStart="edit"
                        className={styles.editButton}
                        aria-label={"Edit " + row.label.toLowerCase()}
                        onClick={() => {
                          toggle(row.key, true);
                          focusControl(controlId);
                        }}
                      >
                        Edit
                      </Button>
                    </div>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>

      {problem ? (
        <div ref={problemRef} tabIndex={-1} className={styles.problem}>
          {problem.kind === "banned" ? (
            <Notice
              tone="warning"
              role="alert"
              title={problem.message}
              action={
                <Button size="sm" variant="secondary" iconStart="edit" onClick={() => {
                    toggle("item", true);
                    focusControl(headingId + "-control-item");
                  }}>
                  Ask for something else
                </Button>
              }
            >
              {allowedInsteadCopy}
            </Notice>
          ) : problem.kind === "signIn" ? (
            <Notice
              tone="warning"
              role="alert"
              title={problem.message}
              action={
                <Button size="sm" variant="primary" href={loginHref(routes.ask)}>
                  Sign in
                </Button>
              }
            />
          ) : (
            <Notice tone="danger" role="alert" title="Your request wasn’t posted">
              {problem.message}
            </Notice>
          )}
        </div>
      ) : null}

      {user === null ? (
        <div className={styles.publish}>
          <Notice tone="info" title="Sign in to post your request">
            Posting needs an account, so neighbors can answer you. Ayllo keeps this request while you sign in.
          </Notice>
          <div className={styles.actions}>
            <Button variant="primary" size="lg" onClick={signInToPost} iconEnd="arrow">
              Sign in to post
            </Button>
            {secondary}
          </div>
        </div>
      ) : (
        <div className={styles.publish}>
          <div className={cx(styles.confirm, confirmError && styles.confirmInvalid)}>
            {callsAllowed ? (
              <Checkbox
                label="Call me when an item matches"
                description="Ayllo calls you first. Say yes to connect to an opted-in giver. You can turn calls off in My activity."
                checked={callOptIn}
                disabled={publishing}
                onChange={(event) => setCallOptIn(event.target.checked)}
              />
            ) : user && phone.data ? (
              <Notice tone="info" title="Want a phone introduction?">
                {phone.data.config.enabled ? "Verify your number and enable calls in Settings. You can also turn them on for this request later in My activity." : phone.data.config.message}
                <Button variant="quiet" size="sm" href={routes.settings}>Phone settings</Button>
              </Notice>
            ) : null}
            <Checkbox
              label="This is what I need. Post it."
              description="Ayllo checks every new post for you and tells you when something fits."
              checked={confirmed}
              aria-invalid={confirmError ? true : undefined}
              onChange={(event) => {
                setConfirmed(event.target.checked);
                if (event.target.checked) setConfirmError(null);
              }}
            />
            {confirmError ? (
              <p className={styles.confirmError} role="alert">
                <Icon name="alert" size="sm" />
                <span>{confirmError}</span>
              </p>
            ) : null}
          </div>
          <div className={styles.actions}>
            <Button variant="primary" size="lg" onClick={publish} loading={publishing} disabled={user === undefined}>
              Post my request
            </Button>
            {secondary}
          </div>
        </div>
      )}
    </section>
  );
}

/** Focus the control inside an editor row once it is on screen. */
function focusControl(id: string) {
  window.requestAnimationFrame(() => document.getElementById(id)?.querySelector<HTMLElement>("input, textarea, select")?.focus());
}

function Editor({ field, fields, error, onChange, onDone }: { field: FieldKey; fields: RequestFields; error?: string; onChange: (key: FieldKey, value: string) => void; onDone: () => void }) {
  const onEnter = (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onDone();
    }
  };
  if (field === "category") {
    return (
      <Field label="Category" hideLabel hint="A label only. Ayllo matches on your words.">
        <Select value={fields.category || categoryFor(fields)} onChange={(event) => onChange("category", event.target.value)}>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </Select>
      </Field>
    );
  }
  if (field === "details") {
    return (
      <Field label="Details" hideLabel error={error} aside={fields.details.length > fieldMax.details * 0.8 ? fields.details.length + " / " + fieldMax.details : undefined}>
        <Textarea rows={3} value={fields.details} maxLength={fieldMax.details} placeholder="Course, edition, size, color…" onChange={(event) => onChange("details", event.target.value)} />
      </Field>
    );
  }
  if (field === "area") {
    return (
      <Field label="Campus or neighborhood" hideLabel error={error} hint="Only the neighborhood, never an address.">
        <PlaceInput value={fields.area} maxLength={fieldMax.area} onChange={(event) => onChange("area", event.target.value)} onKeyDown={onEnter} />
      </Field>
    );
  }
  const labels: Record<"item" | "pickup" | "name", { label: string; placeholder: string; autoComplete?: string }> = {
    item: { label: "What do you need", placeholder: "Calculus textbook for MAT 201, 8th edition" },
    pickup: { label: "Pickup preference", placeholder: "Weekdays after 3 pm, at the library entrance" },
    name: { label: "First name", placeholder: "Your first name", autoComplete: "given-name" },
  };
  const key = field as "item" | "pickup" | "name";
  return (
    <Field label={labels[key].label} hideLabel error={error}>
      <Input value={fields[key]} maxLength={fieldMax[key]} placeholder={labels[key].placeholder} autoComplete={labels[key].autoComplete ?? "off"} onChange={(event) => onChange(key, event.target.value)} onKeyDown={onEnter} />
    </Field>
  );
}
