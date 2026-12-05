"use client";

import { useId, useMemo, useState, type FormEvent } from "react";

import { Button } from "@/components/ayllo/Button";
import { Card } from "@/components/ayllo/Card";
import { RadioPills } from "@/components/ayllo/Choice";
import { Field } from "@/components/ayllo/Field";
import { Input } from "@/components/ayllo/Input";
import { Section } from "@/components/ayllo/Page";
import { useToast } from "@/components/ayllo/Toast";
import { radiusChoices, radiusShortLabel } from "@/lib/client/categories";
import { refreshAfterChange, refreshSession, useSession } from "@/lib/client/hooks";
import { saveArea } from "@/lib/client/session";
import type { Radius } from "@/lib/client/types";

import { orderPlaces, placeLabel } from "./places";
import { SectionLoading } from "./SectionState";
import styles from "./settings.module.css";
import { useErrorMessage } from "./useErrorMessage";

const AREA_MAX = 60;
const radiusOptions = radiusChoices.map((value) => ({ value, label: radiusShortLabel(value) }));

/** My area: a campus or neighborhood plus how far the person can go. */
export function AreaSection() {
  const { user, places } = useSession();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const listId = useId();

  const [typedArea, setArea] = useState<string | null>(null);
  const [pickedRadius, setRadius] = useState<Radius | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Use the saved profile until the person edits. Refreshes never replace unsaved input.
  const savedArea = user?.area ?? "";
  const savedRadius = user?.radius ?? 3;
  const area = typedArea ?? (savedArea ? placeLabel(savedArea) : "");
  const radius = pickedRadius ?? (savedArea ? savedRadius : 3);

  const { campuses, neighborhoods } = useMemo(() => orderPlaces(places), [places]);
  const quickPicks = campuses.slice(0, 4);
  const changed = area.trim().toLowerCase() !== savedArea.trim().toLowerCase() || radius !== savedRadius;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const value = area.trim();
    if (!value) {
      setError("Add your campus or neighborhood, not your street address.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await saveArea(value, radius);
      await Promise.all([refreshSession(), refreshAfterChange()]);
      setArea(null);
      setRadius(null);
      toast.success("Saved. Ayllo is checking your matches again.");
    } catch (failure) {
      setError(errorMessage(failure, "Your area could not be saved. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Section title="My area" headingLevel={3} description="Ayllo shows you items within reach of this place.">
      <Card as="div" className={styles.card}>
        {user === undefined ? (
          <SectionLoading label="Loading your area" />
        ) : (
          <form className={styles.stack} onSubmit={onSubmit} noValidate>
            <Field
              label="Your CUNY campus or neighborhood"
              hint="We never store an address, only your campus or neighborhood."
              error={error}
              required
            >
              <Input
                iconStart="pin"
                value={area}
                onChange={(event) => setArea(event.target.value)}
                list={listId}
                maxLength={AREA_MAX}
                autoComplete="off"
                placeholder="BMCC, Hunter College, Harlem…"
                name="area"
              />
            </Field>
            <datalist id={listId}>
              {[...campuses, ...neighborhoods].map((place) => (
                <option key={place} value={place} />
              ))}
            </datalist>

            {quickPicks.length ? (
              <div className={styles.quick}>
                <span className={styles.quickLabel} id={listId + "-quick"}>
                  CUNY campuses
                </span>
                <ul className={styles.quickList} aria-labelledby={listId + "-quick"}>
                  {quickPicks.map((campus) => {
                    const current = area.trim().toLowerCase() === campus.toLowerCase();
                    return (
                      <li key={campus}>
                        <button
                          type="button"
                          className={styles.quickPick}
                          aria-pressed={current}
                          onClick={() => {
                            setArea(campus);
                            setError(null);
                          }}
                        >
                          {campus}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            <RadioPills
              legend="How far can you go to pick something up?"
              name="radius"
              options={radiusOptions}
              value={radius}
              onChange={setRadius}
              hint="Distances are counted from the middle of your campus or neighborhood."
            />

            <div className={styles.actions}>
              <Button type="submit" variant="primary" loading={saving} disabled={!changed && !!savedArea}>
                Save my area
              </Button>
            </div>
          </form>
        )}
      </Card>
    </Section>
  );
}
