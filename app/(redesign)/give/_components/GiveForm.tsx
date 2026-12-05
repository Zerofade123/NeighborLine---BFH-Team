"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import { routes } from "@/components/ayllo/AppShell";
import { Button } from "@/components/ayllo/Button";
import { Card, Notice } from "@/components/ayllo/Card";
import { Checkbox, RadioPills } from "@/components/ayllo/Choice";
import { Field } from "@/components/ayllo/Field";
import { Icon } from "@/components/ayllo/Icon";
import { Input, Select, Textarea } from "@/components/ayllo/Input";
import { ItemCard } from "@/components/ayllo/ItemCard";
import { Section } from "@/components/ayllo/Page";
import { useToast } from "@/components/ayllo/Toast";
import { toApiError } from "@/lib/client/api";
import { allowedInsteadCopy, attributeLabels, categories, categoryLabel, conditions, emptyAttributes, foodRuleCopy, guessCategory, limits } from "@/lib/client/categories";
import { suggestAttributes } from "@/lib/client/enrichment";
import { firstName } from "@/lib/client/format";
import { refreshAfterChange, usePhoneProfile, useSession } from "@/lib/client/hooks";
import { createListing } from "@/lib/client/listings";
import { loginHref } from "@/lib/client/session";
import type { Attributes, CategoryId, Condition, CreateListingPayload, Listing, SessionUser } from "@/lib/client/types";
import { canUseCalls } from "@/lib/client/voice";

import styles from "../page.module.css";
import { DetailChips, detailKeys, isKnownType, type DetailKey } from "./DetailChips";
import { clearDraft, hasContent, loadDraft, saveDraft, type GiveDraft } from "./draftStore";
import { PhotoPicker } from "./PhotoPicker";

const DEFAULT_PICKUP = "Public place, to be agreed privately";
const FOOD_LINE = "Sealed, unexpired food only. Check the label for allergens.";
const BANNED = /weapons|tasers|explosives|drugs|medication|alcohol|tobacco/i;

type ErrorKey = "photos" | "title" | "condition" | "food" | "area" | "pickup" | "name";
type Errors = Partial<Record<ErrorKey, string>>;

/** Each field sits in a wrapper with this id, so a failed check can move the focus to the first problem. */
const fieldIds: Record<ErrorKey, string> = {
  photos: "give-photos",
  title: "give-title",
  condition: "give-condition",
  food: "give-food",
  area: "give-area",
  pickup: "give-pickup",
  name: "give-name",
};

const errorNames: Record<ErrorKey, string> = {
  photos: "a photo",
  title: "a title",
  condition: "the condition",
  food: "the food check",
  area: "your neighborhood",
  pickup: "a pickup preference",
  name: "your first name",
};

function blank(user: SessionUser | null | undefined): GiveDraft {
  return {
    photos: [],
    title: "",
    category: "other",
    categoryPicked: false,
    condition: null,
    foodConfirmed: false,
    area: user?.area ?? "",
    pickup: DEFAULT_PICKUP,
    name: firstName(user?.name ?? ""),
    description: "",
    attributes: { ...emptyAttributes },
    callOptIn: false,
    savedAt: 0,
  };
}

function validate(form: GiveDraft): Errors {
  const errors: Errors = {};
  if (!form.photos.length) errors.photos = "Add at least one photo of the item.";
  if (!form.title.trim()) errors.title = "Add a title, like the book title and edition.";
  if (form.category === "food") {
    if (!form.foodConfirmed) errors.food = "Confirm the food is sealed, unopened and not past its date.";
  } else if (!form.condition) errors.condition = "Pick the condition.";
  if (!form.area.trim()) errors.area = "Add your campus or neighborhood.";
  if (!form.pickup.trim()) errors.pickup = "Add a pickup preference.";
  if (!form.name.trim()) errors.name = "Add the first name neighbors will see.";
  return errors;
}

/** Campus keys arrive lowercase ("bmcc", "hunter college"): show them the way people write them. */
function placeLabel(place: string): string {
  return place
    .split(" ")
    .map((word) => (word === "bmcc" || word === "cuny" ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

function StepTitle({ step, children }: { step: number; children: ReactNode }) {
  return (
    <>
      <span className={styles.step}>Step {step} of 3</span>
      <span className="ayllo-sr-only">: </span>
      {children}
    </>
  );
}

type Suggest = { state: "idle" | "loading" | "done" | "limit" | "off"; message?: string };
type SubmitError = { tone: "warning" | "danger"; title: string; message: string };

export function GiveForm() {
  const router = useRouter();
  const toast = useToast();
  const { user, aiAvailable, places } = useSession();
  const phone = usePhoneProfile();
  const callsAllowed = canUseCalls(phone.data, "giver");

  const [form, setForm] = useState<GiveDraft>(() => blank(user));
  const [offered, setOffered] = useState<GiveDraft | null>(null);
  const [autosave, setAutosave] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<SubmitError | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [posted, setPosted] = useState(false);
  const [suggest, setSuggest] = useState<Suggest>({ state: "idle" });
  const [suggested, setSuggested] = useState<Set<DetailKey>>(new Set());

  // Offer the draft from an earlier visit, if there is one worth keeping.
  useEffect(() => {
    let alive = true;
    void loadDraft().then((draft) => {
      if (!alive) return;
      if (hasContent(draft)) setOffered(draft);
      else setAutosave(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Keep the draft on this device while the person works.
  useEffect(() => {
    if (!autosave || posted) return;
    const timer = window.setTimeout(() => void saveDraft({ ...form, savedAt: Date.now() }), 400);
    return () => window.clearTimeout(timer);
  }, [form, autosave, posted]);

  function settleDraft() {
    if (offered) setOffered(null);
    if (!autosave) setAutosave(true);
  }

  function change(patch: Partial<GiveDraft>) {
    settleDraft();
    setForm((current) => {
      const next = { ...current, ...patch };
      if (patch.title !== undefined && !next.categoryPicked) next.category = guessCategory(next.title);
      return next;
    });
    setSubmitError(null);
    const touched = Object.keys(patch) as (keyof GiveDraft)[];
    setErrors((current) => {
      const next = { ...current };
      for (const key of touched) {
        if (key === "foodConfirmed") delete next.food;
        else if (key === "category") {
          delete next.food;
          delete next.condition;
        } else delete next[key as ErrorKey];
      }
      return next;
    });
  }

  function continueDraft() {
    if (!offered) return;
    const base = blank(user);
    setForm({ ...base, ...offered, area: offered.area || base.area, name: offered.name || base.name, attributes: { ...emptyAttributes, ...offered.attributes } });
    setOffered(null);
    setAutosave(true);
  }

  function startOver() {
    void clearDraft();
    setForm(blank(user));
    setOffered(null);
    setAutosave(true);
  }

  function setDetail(key: DetailKey, value: string) {
    change({ attributes: { ...form.attributes, [key]: value } });
    setSuggested((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });
  }

  async function suggestDetails() {
    setSuggest({ state: "loading" });
    try {
      const result = await suggestAttributes({ title: form.title.trim(), description: form.description.trim(), photo: form.photos[0] });
      if (!result.available) {
        setSuggest({ state: "off", message: result.message });
        return;
      }
      const found = result.attributes;
      const added = new Set<DetailKey>();
      if (found) {
        const attributes: Attributes = { ...form.attributes };
        for (const key of detailKeys) {
          const value = String(found[key] ?? "").trim();
          if (!value || attributes[key]) continue;
          if (key === "objectType" && !isKnownType(value)) continue;
          attributes[key] = key === "objectType" ? value.toLowerCase() : value;
          added.add(key);
        }
        change({ attributes });
      }
      setSuggested(added);
      setSuggest({
        state: "done",
        message: added.size ? result.message || "Suggestions only. Check each detail before publishing." : "Ayllo found nothing to add. Add details yourself if they help.",
      });
    } catch (failure) {
      const error = toApiError(failure);
      if (error.signIn) router.push(loginHref(routes.give));
      else if (error.status === 429) setSuggest({ state: "limit" });
      else setSuggest({ state: "idle", message: error.message });
    }
  }

  function focusFirst(found: Errors) {
    const first = (Object.keys(fieldIds) as ErrorKey[]).find((key) => found[key]);
    if (!first) return;
    const wrapper = document.getElementById(fieldIds[first]);
    const control = wrapper?.matches("button, input, select, textarea") ? wrapper : wrapper?.querySelector<HTMLElement>("input:not([type=file]), select, textarea, button");
    (control as HTMLElement | null | undefined)?.focus();
    wrapper?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (publishing) return;
    const found = validate(form);
    setErrors(found);
    setSubmitError(null);
    if (Object.keys(found).length) {
      focusFirst(found);
      return;
    }
    const title = form.title.trim();
    const payload: CreateListingPayload = {
      kind: "offer",
      title,
      // The server needs a description: the title stands in when the person adds none.
      description: form.description.trim() || title,
      category: form.category,
      condition: form.category === "food" ? "Not applicable" : (form.condition as Condition),
      name: form.name.trim(),
      area: form.area.trim(),
      pickup: form.pickup.trim(),
      photos: form.photos,
      attributes: { ...emptyAttributes, ...form.attributes, condition: "" },
      callOptIn: callsAllowed && form.callOptIn,
    };
    setPublishing(true);
    try {
      await createListing(payload);
      setPosted(true);
      void clearDraft();
      toast.success("Posted. Neighbors who asked for this will see it.");
      void refreshAfterChange();
    } catch (failure) {
      const error = toApiError(failure);
      if (error.signIn) {
        router.push(loginHref(routes.give));
        return;
      }
      if (error.status === 400 && BANNED.test(error.message)) setSubmitError({ tone: "warning", title: "This item can't be posted", message: error.message });
      else setSubmitError({ tone: "danger", title: "Your item wasn't posted", message: error.message });
    } finally {
      setPublishing(false);
    }
  }

  if (posted) {
    return (
      <Card className={styles.success} role="status">
        <span className={styles.successMark} aria-hidden="true">
          <Icon name="check" size="lg" />
        </span>
        <h2 className={styles.successTitle}>Posted</h2>
        <p className={styles.successText}>Your item is live. Next, review interested neighbors in My activity, choose one recipient, and arrange pickup. It is reserved only after you choose.</p>
        <Button href={routes.me} variant="primary" iconEnd="arrow">
          View my item activity
        </Button>
      </Card>
    );
  }

  const food = form.category === "food";
  const errorList = (Object.keys(fieldIds) as ErrorKey[]).filter((key) => errors[key]);
  const preview: Listing = {
    id: "preview",
    title: form.title.trim() || "Your item",
    description: form.description.trim() || form.title.trim(),
    category: form.category,
    kind: "offer",
    condition: food ? "Not applicable" : (form.condition ?? "Not applicable"),
    area: form.area.trim(),
    pickup: form.pickup.trim(),
    attributes: form.attributes,
    photos: form.photos,
    status: "available",
    createdAt: 0,
    mine: false,
    name: form.name.trim() || "You",
  };
  const details = detailKeys.filter((key) => form.attributes[key]);
  const showSuggest = aiAvailable && suggest.state !== "limit" && suggest.state !== "off";

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      {offered ? (
        <Notice
          tone="info"
          icon="edit"
          title="You have a draft from earlier"
          action={
            <div className={styles.row}>
              <Button variant="primary" size="sm" onClick={continueDraft}>
                Continue your draft
              </Button>
              <Button variant="quiet" size="sm" onClick={startOver}>
                Start over
              </Button>
            </div>
          }
        >
          {offered.title.trim() ? "“" + offered.title.trim() + "”" : "Your photos"}
          {offered.photos.length ? ", with " + offered.photos.length + (offered.photos.length === 1 ? " photo" : " photos") : ""}. It is kept on this device only.
        </Notice>
      ) : null}

      <Section title={<StepTitle step={1}>Add photos</StepTitle>} description="Photo first. Up to 4, and the first one is the cover.">
        <div id={fieldIds.photos} tabIndex={-1} className={styles.anchor}>
          <PhotoPicker photos={form.photos} onChange={(photos) => change({ photos })} error={errors.photos} />
        </div>
      </Section>

      <Section title={<StepTitle step={2}>Describe it</StepTitle>} description="Only what a neighbor needs to say yes.">
        <div className={styles.fields}>
          <div id={fieldIds.title}>
            <Field label="Title" error={errors.title} required aside={form.title.length > limits.title - 20 ? form.title.length + " / " + limits.title : undefined}>
              <Input value={form.title} maxLength={limits.title} placeholder="Calculus: Early Transcendentals, 8th edition" autoComplete="off" onChange={(event) => change({ title: event.target.value })} />
            </Field>
          </div>

          <Field label="Category" hint={form.categoryPicked ? undefined : "Picked from your title. Change it if it's wrong."}>
            <Select value={form.category} onChange={(event) => change({ category: event.target.value as CategoryId, categoryPicked: true })}>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </Select>
          </Field>

          {food ? (
            <div id={fieldIds.food} className={styles.food}>
              <Notice tone="warning" icon="food" title="Food rule">
                {foodRuleCopy}
              </Notice>
              <Checkbox
                label="It is sealed, unopened and not past its date"
                checked={form.foodConfirmed}
                required
                aria-invalid={errors.food ? true : undefined}
                onChange={(event) => change({ foodConfirmed: event.target.checked })}
              />
              {errors.food ? (
                <p className={styles.inlineError} role="alert">
                  <Icon name="alert" size="sm" />
                  <span>{errors.food}</span>
                </p>
              ) : null}
            </div>
          ) : (
            <div id={fieldIds.condition}>
              <RadioPills
                legend="Condition"
                name="condition"
                options={conditions.map((condition) => ({ value: condition, label: condition }))}
                value={form.condition}
                onChange={(condition) => change({ condition })}
              />
              {errors.condition ? (
                <p className={styles.inlineError} role="alert">
                  <Icon name="alert" size="sm" />
                  <span>{errors.condition}</span>
                </p>
              ) : null}
            </div>
          )}

          <div id={fieldIds.area}>
            <Field label="Campus or neighborhood" error={errors.area} required hint="Only the campus or neighborhood is shown. Never an address.">
              <Input value={form.area} maxLength={limits.area} list="give-places" iconStart="pin" autoComplete="off" placeholder="BMCC, Hunter College, Harlem" onChange={(event) => change({ area: event.target.value })} />
            </Field>
            <datalist id="give-places">
              {places.map((place) => (
                <option key={place} value={placeLabel(place)} />
              ))}
            </datalist>
          </div>

          <div id={fieldIds.pickup}>
            <Field label="Pickup preference" error={errors.pickup} required hint="Meet in a public place: a library entrance, a main gate, a building lobby.">
              <Input value={form.pickup} maxLength={limits.pickup} onChange={(event) => change({ pickup: event.target.value })} />
            </Field>
          </div>

          <div id={fieldIds.name}>
            <Field label="First name" error={errors.name} required hint="Neighbors see your first name only.">
              <Input value={form.name} maxLength={limits.name} autoComplete="given-name" onChange={(event) => change({ name: event.target.value })} />
            </Field>
          </div>

          <Field label="Description" optional hint={food ? "What is in it and the best-by dates." : "Course, edition, what is included, anything a neighbor should know."}>
            <Textarea value={form.description} maxLength={limits.description} rows={3} onChange={(event) => change({ description: event.target.value })} />
          </Field>

          <div className={styles.detailsBlock}>
            <div className={styles.detailsHead}>
              <h3 className={styles.subTitle}>Details for matching</h3>
              <p className={styles.muted}>Optional. Ayllo uses them to find the neighbors who asked for this.</p>
            </div>
            {showSuggest ? (
              <div className={styles.suggest}>
                <Button
                  variant="secondary"
                  size="sm"
                  iconStart="sparkle"
                  loading={suggest.state === "loading"}
                  disabled={!form.photos.length}
                  onClick={() => void suggestDetails()}
                >
                  Suggest details from the photo
                </Button>
                {!form.photos.length ? <span className={styles.muted}>Add a photo first.</span> : null}
              </div>
            ) : null}
            {suggest.state === "limit" ? (
              <Notice tone="info" icon="sparkle">
                Add details yourself, it takes a moment.
              </Notice>
            ) : suggest.message ? (
              <p className={styles.muted} role="status">
                {suggest.message}
              </p>
            ) : null}
            <DetailChips attributes={form.attributes} suggested={suggested} onChange={setDetail} loading={suggest.state === "loading"} />
          </div>

          {callsAllowed ? (
            <Checkbox
              label="Ayllo may call matching neighbors for me"
              description="Only neighbors who opted in to calls. You can stop it anytime in My items."
              checked={form.callOptIn}
              onChange={(event) => change({ callOptIn: event.target.checked })}
            />
          ) : phone.data ? (
            <Notice tone="info" title="Phone introductions are optional">
              {phone.data.config.enabled ? "Verify your number and enable giver connections in Settings. You can turn them on for this item later in My activity." : phone.data.config.message}
              <Button variant="quiet" size="sm" href={routes.settings}>Phone settings</Button>
            </Notice>
          ) : null}
        </div>
      </Section>

      <Section title={<StepTitle step={3}>Check and post</StepTitle>} description="This is how neighbors will see it on the board.">
        <div className={styles.preview}>
          <div className={styles.previewCard} inert>
            <ItemCard item={preview} href="#" headingLevel={3} />
          </div>
          <dl className={styles.lines}>
            <div>
              <dt>Category</dt>
              <dd>{categoryLabel(form.category)}</dd>
            </div>
            <div>
              <dt>Condition</dt>
              <dd>{food ? FOOD_LINE : (form.condition ?? "Not picked yet")}</dd>
            </div>
            <div>
              <dt>Where</dt>
              <dd>{form.area.trim() || "Not set yet"}</dd>
            </div>
            <div>
              <dt>Pickup</dt>
              <dd>{form.pickup.trim() || "Not set yet"}</dd>
            </div>
            {details.length ? (
              <div>
                <dt>Details</dt>
                <dd>{details.map((key) => attributeLabels[key] + ": " + form.attributes[key]).join(" · ")}</dd>
              </div>
            ) : null}
            {form.description.trim() ? (
              <div>
                <dt>Description</dt>
                <dd className={styles.description}>{form.description.trim()}</dd>
              </div>
            ) : null}
          </dl>
        </div>

        {errorList.length ? (
          <Notice tone="danger" title="A few things are missing" role="alert">
            Add {errorList.map((key) => errorNames[key]).join(", ")}.
          </Notice>
        ) : null}

        {submitError ? (
          <Notice tone={submitError.tone} title={submitError.title} role="alert">
            <p>{submitError.message}</p>
            {submitError.tone === "warning" ? <p className={styles.allowed}>{allowedInsteadCopy}</p> : null}
          </Notice>
        ) : null}

        <div className={styles.submit}>
          <Button type="submit" variant="primary" size="lg" iconStart="gift" loading={publishing}>
            Post item
          </Button>
          <p className={styles.muted}>Everything on Ayllo is free. You choose one neighbor, and you meet in a public place.</p>
        </div>
      </Section>
    </form>
  );
}
