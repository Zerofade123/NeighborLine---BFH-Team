/*
  Place names for the My area field. The server sends `places` already title-cased
  ("Bmcc", "Cuny Graduate Center"): fix the acronyms and put the 19 CUNY campuses first.
  The server matches places case-insensitively, so the label is also a valid value to save.
*/

/** The 19 CUNY campuses, in the server's order (lib/community/places.ts, cunyCampuses). */
const CUNY_CAMPUSES = [
  "bmcc",
  "hunter college",
  "city college",
  "baruch college",
  "john jay college",
  "cuny graduate center",
  "guttman community college",
  "city tech",
  "brooklyn college",
  "medgar evers college",
  "kingsborough community college",
  "queens college",
  "york college",
  "laguardia community college",
  "queensborough community college",
  "lehman college",
  "hostos community college",
  "bronx community college",
  "college of staten island",
];

const ACRONYMS: Record<string, string> = { bmcc: "BMCC", cuny: "CUNY", ccny: "CCNY", nyc: "NYC" };

/** "bmcc" or "Bmcc" → "BMCC", "cuny graduate center" → "CUNY Graduate Center", "st george" → "St George". */
export function placeLabel(place: string): string {
  return place
    .trim()
    .split(/\s+/)
    .map((word) => ACRONYMS[word.toLowerCase()] ?? (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

export function isCampus(place: string): boolean {
  return CUNY_CAMPUSES.includes(place.trim().toLowerCase());
}

/** Campuses first (in CUNY order), then the neighborhoods A to Z, without duplicates. */
export function orderPlaces(places: readonly string[]): { campuses: string[]; neighborhoods: string[] } {
  const seen = new Set<string>();
  const campuses: string[] = [];
  const neighborhoods: string[] = [];
  for (const place of places) {
    const key = place.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    (isCampus(key) ? campuses : neighborhoods).push(placeLabel(place));
  }
  const rank = (label: string) => CUNY_CAMPUSES.indexOf(label.toLowerCase());
  campuses.sort((a, b) => rank(a) - rank(b));
  neighborhoods.sort((a, b) => a.localeCompare(b));
  return { campuses, neighborhoods };
}
