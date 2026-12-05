/*
  Keeps internal and test data out of the interface.
  The automated suites create rows such as "QA chair — local only" or "QA match …";
  they must stay in the database (tests depend on them) but never reach a screen.
  Every list function in lib/client applies hideTestData before returning.
*/

const TEST_PATTERNS: RegExp[] = [
  /\bqa\b/i, // "QA chair", "QA match", "QA neighborhood"
  /\blocal[\s-]only\b/i,
  /\btest (?:listing|item|request|need|match|post|user|account|data|number|photo)s?\b/i,
  /^\s*test(?:ing)?\s*(?:\d+|[-—:#].*)?$/i, // "test", "Test 2", "test: chair" but not "Test prep books"
  /\b(?:e2e|smoke[\s-]test|do not use|lorem ipsum|placeholder|dummy)\b/i,
  /\bboundary\b.*\b(?:upload|photo)\b|\b(?:upload|photo)\b.*\bboundary\b/i, // "Four-photo upload boundary"
  /\bfor ownership and status checks\b/i,
];

/** True when a piece of text looks like it was written by a test or a seed script. */
export function looksLikeTestText(text: unknown): boolean {
  const value = String(text ?? "");
  return value !== "" && TEST_PATTERNS.some((pattern) => pattern.test(value));
}

type Labelled = {
  id?: unknown;
  sample?: unknown;
  title?: unknown;
  description?: unknown;
  name?: unknown;
  area?: unknown;
  needTitle?: unknown;
  message?: unknown;
  label?: unknown;
  item?: unknown;
};

/** True when any human-readable field of a listing, need, match, request or block is test data. */
export function isTestData(record: unknown): boolean {
  if (!record || typeof record !== "object") return false;
  const value = record as Labelled;
  if (value.sample === true || (typeof value.id === "string" && value.id.startsWith("example-"))) return true;
  if (
    looksLikeTestText(value.title) ||
    looksLikeTestText(value.description) ||
    looksLikeTestText(value.name) ||
    looksLikeTestText(value.area) ||
    looksLikeTestText(value.needTitle) ||
    looksLikeTestText(value.message) ||
    looksLikeTestText(value.label)
  ) {
    return true;
  }
  return value.item ? isTestData(value.item) : false;
}

/** Remove test data from any list before it is rendered. */
export function hideTestData<T>(list: readonly T[] | null | undefined): T[] {
  return (list ?? []).filter((entry) => !isTestData(entry));
}
