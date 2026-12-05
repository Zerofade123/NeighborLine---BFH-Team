"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { Notice } from "@/components/ayllo/Card";
import { Field } from "@/components/ayllo/Field";
import { Icon } from "@/components/ayllo/Icon";
import { Input, Textarea } from "@/components/ayllo/Input";
import { Container, PageHeader } from "@/components/ayllo/Page";
import { SignInGate } from "@/components/ayllo/SignInGate";
import { Skeleton, SkeletonGroup } from "@/components/ayllo/Skeleton";
import { toApiError } from "@/lib/client/api";
import { requestDraft } from "@/lib/client/enrichment";
import { useSession } from "@/lib/client/hooks";
import { DEFAULT_PICKUP } from "@/lib/client/talk/draft";
import { cleanItem } from "@/lib/client/talk/script";
import type { SessionUser } from "@/lib/client/types";

import styles from "./AskView.module.css";
import { PlaceInput, placeLabel } from "./PlaceInput";
import { RequestSummary } from "./RequestSummary";
import { emptyFields, fieldMax, stripLookingFor, takeHandoff, validateFields, type FieldErrors, type FieldKey, type RequestFields } from "./requestFields";

const AI_RESTING = "Ayllo’s writing help is resting until tomorrow. You can still type your request.";

export function AskView({ initialItem }: { initialItem: string }) {
  return (
    <Container size="narrow">
      <PageHeader title="Request an item" description="Describe what you need by talking or typing, review the summary, then publish. This posts your need; it does not reserve an item." />
      <SignInGate
        title="Sign in to ask"
        description="Posting a request needs an account, so neighbors can answer you. It only takes a minute, and it’s always free."
        icon="search"
        fallback={<AskSkeleton />}
      >
        <SignedInAsk initialItem={initialItem} />
      </SignInGate>
    </Container>
  );
}

function AskSkeleton() {
  return (
    <SkeletonGroup label="Loading the request form">
      <Skeleton variant="block" height="calc(var(--space-12) + var(--space-4))" />
      <Skeleton variant="text" width="30%" />
      <Skeleton variant="block" height="var(--control-md)" />
      <Skeleton variant="block" height="var(--space-12)" />
    </SkeletonGroup>
  );
}

function initialFields(user: SessionUser | null | undefined, item: string): RequestFields {
  return {
    ...emptyFields,
    item: cleanItem(item).slice(0, fieldMax.item),
    area: user?.area ? placeLabel(user.area) : "",
    name: user?.name ? user.name.trim().split(/\s+/)[0].slice(0, fieldMax.name) : "",
    pickup: DEFAULT_PICKUP,
  };
}

function SignedInAsk({ initialItem }: { initialItem: string }) {
  const { user, aiAvailable } = useSession();
  const [fields, setFields] = useState<RequestFields>(() => initialFields(user, initialItem));
  const [stage, setStage] = useState<"form" | "review">("form");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [tidying, setTidying] = useState(false);
  const [tidyNote, setTidyNote] = useState<{ tone: "info" | "warning"; text: string } | null>(null);
  const [restored, setRestored] = useState(false);
  const itemRef = useRef<HTMLInputElement>(null);

  // A request kept while the person signed in (from Talk to Ayllo or a lapsed session) opens on its summary.
  useEffect(() => {
    const kept = takeHandoff();
    if (!kept) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage is only readable after mount.
    setFields({ ...kept, area: kept.area || (user?.area ? placeLabel(user.area) : ""), name: kept.name || user?.name || "" });
    setStage("review");
    setRestored(true);
  }, [user]);

  function update(key: FieldKey, value: string) {
    setFields((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function review(event: FormEvent) {
    event.preventDefault();
    const found = validateFields(fields);
    if (Object.values(found).some(Boolean)) {
      setErrors(found);
      const form = event.currentTarget as HTMLFormElement;
      window.requestAnimationFrame(() => form.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      return;
    }
    setStage("review");
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  async function tidy() {
    const notes = [fields.item.trim(), fields.details.trim()].filter(Boolean).join(". ");
    if (!notes) {
      setErrors((current) => ({ ...current, item: "Write a few words first, then Ayllo can tidy them." }));
      itemRef.current?.focus();
      return;
    }
    setTidying(true);
    setTidyNote(null);
    try {
      const result = await requestDraft(notes);
      if (result.available && result.draft) {
        const item = cleanItem(result.draft.title.replace(/^\s*looking for\s+/i, "")).slice(0, fieldMax.item);
        const details = stripLookingFor(result.draft.description).slice(0, fieldMax.details);
        setFields((current) => ({ ...current, item: item || current.item, details: details || current.details }));
        setTidyNote({ tone: "info", text: "Ayllo tidied your words. Check them, they’re still yours to change." });
      } else {
        setTidyNote({ tone: "warning", text: result.message || "Ayllo couldn’t tidy this one. Your words are fine as they are." });
      }
    } catch (error) {
      const failure = toApiError(error);
      setTidyNote({ tone: "warning", text: failure.status === 429 ? AI_RESTING : failure.message });
    } finally {
      setTidying(false);
    }
  }

  if (stage === "review") {
    return (
      <RequestSummary
        fields={fields}
        onChange={setFields}
        entryMode="typed"
        autoFocus
        note={restored ? "Welcome back. Here’s the request you started." : null}
        secondary={
          <Button variant="quiet" size="lg" iconStart="back" onClick={() => setStage("form")}>
            Back to the form
          </Button>
        }
      />
    );
  }

  return (
    <div className={styles.flow}>
      <Link href={routes.talk} className={styles.talkCard}>
        <span className={styles.orb} aria-hidden="true">
          <Icon name="mic" size="lg" />
        </span>
        <span className={styles.talkText}>
          <span className={styles.talkTitle}>Talk to Ayllo</span>
          <span className={styles.talkLead}>Say what you need. Ayllo asks a few short questions and writes the request for you.</span>
        </span>
        <span className={styles.talkGo} aria-hidden="true">
          <Icon name="arrow" />
        </span>
      </Link>

      <div className={styles.divider}>
        <span>or type it</span>
      </div>

      <form className={styles.form} onSubmit={review} noValidate aria-label="Type your request">
        <Field label="What do you need" required error={errors.item} hint="The item, with the course and edition for a textbook." aside={fields.item.length > fieldMax.item * 0.8 ? fields.item.length + " / " + fieldMax.item : undefined}>
          <Input
            ref={itemRef}
            value={fields.item}
            maxLength={fieldMax.item}
            placeholder="Calculus textbook for MAT 201, 8th edition"
            autoComplete="off"
            enterKeyHint="next"
            onChange={(event) => update("item", event.target.value)}
          />
        </Field>

        <Field label="Details" optional error={errors.details} hint="Anything that helps a neighbor: size, color, model, when you need it.">
          <Textarea
            rows={3}
            value={fields.details}
            maxLength={fieldMax.details}
            placeholder="Any edition from the 7th is fine. Class starts Monday."
            onChange={(event) => update("details", event.target.value)}
          />
        </Field>

        {aiAvailable ? (
          <div className={styles.tidy}>
            <Button variant="secondary" size="sm" iconStart="sparkle" onClick={tidy} loading={tidying}>
              Tidy my words
            </Button>
            <span className={styles.tidyHint}>Optional. Ayllo rewrites your notes, you check them.</span>
          </div>
        ) : null}
        {tidyNote ? (
          <Notice tone={tidyNote.tone} role="status">
            {tidyNote.text}
          </Notice>
        ) : null}

        <div className={styles.pair}>
          <Field label="Campus or neighborhood" required error={errors.area} hint="Never an address.">
            <PlaceInput value={fields.area} maxLength={fieldMax.area} placeholder="BMCC or Harlem" onChange={(event) => update("area", event.target.value)} />
          </Field>
          <Field label="First name" required error={errors.name} hint="What neighbors will see.">
            <Input value={fields.name} maxLength={fieldMax.name} autoComplete="given-name" onChange={(event) => update("name", event.target.value)} />
          </Field>
        </div>

        <Field label="Pickup preference" error={errors.pickup} hint="Meet in a public place: a library entrance, a main gate, a building lobby.">
          <Input value={fields.pickup} maxLength={fieldMax.pickup} placeholder="Weekdays after 3 pm, at the library entrance" onChange={(event) => update("pickup", event.target.value)} />
        </Field>

        <div className={styles.submit}>
          <Button type="submit" variant="primary" size="lg" iconEnd="arrow">
            Review my request
          </Button>
          <p className={styles.submitHint}>Nothing is posted until you check it.</p>
        </div>
      </form>
    </div>
  );
}
