"use client";

import { useState } from "react";

import { Button } from "@/components/ayllo/Button";
import { Chip } from "@/components/ayllo/Chip";
import { Field } from "@/components/ayllo/Field";
import { Input, Select } from "@/components/ayllo/Input";
import { Skeleton, SkeletonGroup } from "@/components/ayllo/Skeleton";
import { attributeLabels, cleanAttribute, objectTypes } from "@/lib/client/categories";
import type { Attributes } from "@/lib/client/types";

import styles from "./DetailChips.module.css";

/** The details a giver can see and edit. Condition has its own control in the form. */
export const detailKeys = ["objectType", "size", "color", "material"] as const;
export type DetailKey = (typeof detailKeys)[number];

const TYPE_HELP = "Ayllo matches on a fixed list of types. Pick one from the list.";

export function isKnownType(value: string): boolean {
  return (objectTypes as readonly string[]).includes(value.trim().toLowerCase());
}

export interface DetailChipsProps {
  attributes: Attributes;
  /** Details Ayllo suggested and the person has not touched yet: shown in the accent tone. */
  suggested: ReadonlySet<DetailKey>;
  onChange: (key: DetailKey, value: string) => void;
  /** Ayllo is reading the photo: show placeholder chips. */
  loading?: boolean;
}

/** Editable chips for type, size, color and material, plus a small form to add one by hand. */
export function DetailChips({ attributes, suggested, onChange, loading = false }: DetailChipsProps) {
  const filled = detailKeys.filter((key) => attributes[key]);
  const free = detailKeys.filter((key) => !attributes[key]);
  const [key, setKey] = useState<DetailKey | "">("");
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const adding: DetailKey | "" = key && free.includes(key) ? key : "";

  function edit(target: DetailKey, next: string) {
    const clean = cleanAttribute(next);
    if (target === "objectType" && clean && !isKnownType(clean)) {
      setProblem(TYPE_HELP);
      return;
    }
    setProblem(null);
    onChange(target, target === "objectType" ? clean.toLowerCase() : clean);
  }

  function add() {
    if (!adding) return;
    const clean = cleanAttribute(value);
    if (!clean) {
      setProblem("Type a " + attributeLabels[adding].toLowerCase() + " first.");
      return;
    }
    edit(adding, clean);
    if (adding !== "objectType" || isKnownType(clean)) {
      setKey("");
      setValue("");
    }
  }

  return (
    <div className={styles.details}>
      {loading ? (
        <SkeletonGroup label="Ayllo is reading the photo" className={styles.chips}>
          <Skeleton variant="block" width="12ch" height="var(--control-xs)" className={styles.chipSkeleton} />
          <Skeleton variant="block" width="10ch" height="var(--control-xs)" className={styles.chipSkeleton} />
          <Skeleton variant="block" width="14ch" height="var(--control-xs)" className={styles.chipSkeleton} />
        </SkeletonGroup>
      ) : filled.length ? (
        <ul className={styles.chips} aria-label="Details for matching">
          {filled.map((detail) => (
            <li key={detail}>
              <Chip
                label={attributeLabels[detail]}
                value={attributes[detail]}
                tone={suggested.has(detail) ? "accent" : "primary"}
                onEdit={(next) => edit(detail, next)}
                onRemove={() => onChange(detail, "")}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>No details yet. A type, size or color helps Ayllo find the right neighbor.</p>
      )}

      {free.length ? (
        <div className={styles.add}>
          <Field label="Add a detail" className={styles.addKey}>
            <Select
              value={adding}
              onChange={(event) => {
                setKey(event.target.value as DetailKey | "");
                setValue("");
                setProblem(null);
              }}
            >
              <option value="">Choose a detail</option>
              {free.map((detail) => (
                <option key={detail} value={detail}>
                  {attributeLabels[detail]}
                </option>
              ))}
            </Select>
          </Field>
          {adding ? (
            <Field label={attributeLabels[adding]} className={styles.addValue}>
              {adding === "objectType" ? (
                <Select value={value} onChange={(event) => setValue(event.target.value)}>
                  <option value="">Choose a type</option>
                  {objectTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  value={value}
                  maxLength={40}
                  placeholder={adding === "size" ? "e.g. medium, 15 inch" : adding === "color" ? "e.g. navy" : "e.g. wool"}
                  onChange={(event) => setValue(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      add();
                    }
                  }}
                />
              )}
            </Field>
          ) : null}
          {adding ? (
            <Button variant="secondary" iconStart="plus" onClick={add} className={styles.addButton}>
              Add
            </Button>
          ) : null}
        </div>
      ) : null}

      {problem ? (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
