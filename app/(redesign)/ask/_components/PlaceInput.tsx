"use client";

import { useId, useMemo, type Ref } from "react";

import { Input, type InputProps } from "@/components/ayllo/Input";
import { useSession } from "@/lib/client/hooks";

const ACRONYMS = new Set(["bmcc", "cuny", "nyc", "kbcc", "lagcc", "qcc", "bcc", "csi", "sps", "jjay", "mec", "ccny", "lic"]);

/** "hunter college" → "Hunter College", "bmcc" → "BMCC". The server sends campus names as lowercase keys. */
export function placeLabel(place: string): string {
  return place
    .trim()
    .split(/\s+/)
    .map((word) => (ACRONYMS.has(word.toLowerCase()) ? word.toUpperCase() : word === word.toLowerCase() ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(" ");
}

/** Campuses first, then neighborhoods, each once. */
function suggestions(places: readonly string[]): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const place of places) {
    const label = placeLabel(place);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    list.push(label);
  }
  const campus = (label: string) => /\b(college|bmcc|cuny|university|community)\b/i.test(label);
  return [...list.filter(campus), ...list.filter((label) => !campus(label))];
}

export interface PlaceInputProps extends Omit<InputProps, "list" | "iconStart"> {
  ref?: Ref<HTMLInputElement>;
}

/** The campus or neighborhood input, with the places the server knows as suggestions. Use inside a Field. */
export function PlaceInput({ ref, ...rest }: PlaceInputProps) {
  const listId = useId();
  const { places } = useSession();
  const options = useMemo(() => suggestions(places), [places]);
  return (
    <>
      <Input ref={ref} iconStart="pin" list={listId} autoComplete="off" {...rest} />
      <datalist id={listId}>
        {options.map((place) => (
          <option key={place} value={place} />
        ))}
      </datalist>
    </>
  );
}
