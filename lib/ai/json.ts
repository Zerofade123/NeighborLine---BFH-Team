// Shared by every adapter: a model reply only counts when it is JSON that fits the requested schema.
import type { JsonSchema } from "./types.ts";

/**
 * Checks a value against the subset of JSON Schema the app uses: object (properties, required,
 * additionalProperties: false), array (items), string, number, integer, boolean, null, enum and const.
 * Other keywords are ignored. Length limits and business rules stay with the callers.
 */
export function matchesSchema(value: unknown, schema: JsonSchema | undefined): boolean {
  if (!schema || typeof schema !== "object") return true;
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) return false;
  if ("const" in schema && schema.const !== value) return false;
  switch (schema.type) {
    case "object": {
      if (!value || typeof value !== "object" || Array.isArray(value)) return false;
      const record = value as Record<string, unknown>;
      const properties = (schema.properties || {}) as Record<string, JsonSchema>;
      const required = Array.isArray(schema.required) ? (schema.required as string[]) : [];
      if (required.some((key) => !(key in record))) return false;
      if (schema.additionalProperties === false && Object.keys(record).some((key) => !(key in properties))) return false;
      return Object.entries(properties).every(([key, child]) => !(key in record) || matchesSchema(record[key], child));
    }
    case "array":
      return Array.isArray(value) && value.every((entry) => matchesSchema(entry, schema.items as JsonSchema | undefined));
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    case "null":
      return value === null;
    default:
      return true;
  }
}

/** Parses the text of a model reply. Returns the object, or null when it is not JSON or does not fit the schema. */
export function parseStructured(text: unknown, schema: JsonSchema): unknown | null {
  if (typeof text !== "string" || !text.trim()) return null;
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && matchesSchema(value, schema) ? value : null;
  } catch {
    return null;
  }
}
