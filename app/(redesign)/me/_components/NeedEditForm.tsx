"use client";
/* Inline form to edit an open need: neighborhood, description, matching details. */
import { useId, useState } from "react";

import { Button } from "@/components/ayllo/Button";
import { Notice } from "@/components/ayllo/Card";
import { Field } from "@/components/ayllo/Field";
import { Input, Select, Textarea } from "@/components/ayllo/Input";
import { cleanAttribute, limits, objectTypes } from "@/lib/client/categories";
import { refreshAfterChange, useSession } from "@/lib/client/hooks";
import { saveNeedDetails } from "@/lib/client/needs";
import type { Need } from "@/lib/client/types";

import styles from "./NeedCard.module.css";
import { errorText } from "./shared";

/** "bmcc" → "BMCC", "hunter college" → "Hunter College". */
function placeLabel(place: string): string {
  if (/^bmcc$/i.test(place)) return "BMCC";
  return place.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function NeedEditForm({ need, onCancel, onSaved }: { need: Need; onCancel: () => void; onSaved: () => void }) {
  const { places } = useSession();
  const listId = useId();
  const [area, setArea] = useState(need.area);
  const [description, setDescription] = useState(need.description);
  const [objectType, setObjectType] = useState(String(need.attributes?.objectType ?? ""));
  const [size, setSize] = useState(String(need.attributes?.size ?? ""));
  const [color, setColor] = useState(String(need.attributes?.color ?? ""));
  const [material, setMaterial] = useState(String(need.attributes?.material ?? ""));
  const [areaError, setAreaError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const knownType = !objectType || (objectTypes as readonly string[]).includes(objectType);

  async function submit() {
    if (!area.trim()) {
      setAreaError("Add your CUNY campus or neighborhood.");
      return;
    }
    setAreaError(null);
    setFailure(null);
    setSaving(true);
    try {
      await saveNeedDetails(need.id, {
        area,
        description,
        attributes: {
          objectType: knownType ? objectType : "",
          size: cleanAttribute(size),
          color: cleanAttribute(color),
          material: cleanAttribute(material),
          condition: String(need.attributes?.condition ?? ""),
        },
      });
      await refreshAfterChange();
      onSaved();
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className={styles.form}
      aria-label="Edit details"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Field label="Campus or neighborhood" error={areaError} required>
        <Input value={area} maxLength={limits.area} list={listId} autoComplete="off" onChange={(event) => setArea(event.target.value)} />
      </Field>
      <datalist id={listId}>
        {places.map((place) => (
          <option key={place} value={placeLabel(place)} />
        ))}
      </datalist>
      <Field label="Details" optional hint="Course, edition, size or anything a giver should know.">
        <Textarea rows={3} value={description} maxLength={limits.description} onChange={(event) => setDescription(event.target.value)} />
      </Field>
      <div className={styles.grid}>
        <Field label="Type" optional>
          <Select value={knownType ? objectType : ""} onChange={(event) => setObjectType(event.target.value)}>
            <option value="">Any type</option>
            {objectTypes.map((type) => (
              <option key={type} value={type}>
                {type[0].toUpperCase() + type.slice(1)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Size" optional>
          <Input value={size} maxLength={40} placeholder="M, small, 8th edition" onChange={(event) => setSize(event.target.value)} />
        </Field>
        <Field label="Color" optional>
          <Input value={color} maxLength={40} onChange={(event) => setColor(event.target.value)} />
        </Field>
        <Field label="Material" optional>
          <Input value={material} maxLength={40} onChange={(event) => setMaterial(event.target.value)} />
        </Field>
      </div>
      {failure ? (
        <Notice tone="danger" role="alert">
          {failure}
        </Notice>
      ) : null}
      <div className={styles.actions}>
        <Button type="submit" variant="primary" size="sm" loading={saving}>
          Save details
        </Button>
        <Button variant="quiet" size="sm" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
