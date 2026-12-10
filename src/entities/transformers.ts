import type { ValueTransformer } from "typeorm";

export interface NamedRef {
  id: number | null;
  name: string;
}

// Matches `"name": "<anything>", "id": 123` – used when the stored JSON is malformed
// (some source rows contain unescaped quotes, e.g. `"D"Angelo Productions"`).
const NAMED_REF_FALLBACK = /"name":\s*"(.*?)",\s*"id":\s*(\d+)/g;

// Some malformed rows also contain Python-style escapes such as `\xa0`.
const cleanName = (name: string) =>
  name.replace(/\\x([0-9a-fA-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))).trim();

/** Parses a JSON array of `{id, name}` objects, tolerating malformed source data. */
export function parseNamedRefs(raw: unknown): NamedRef[] {
  if (typeof raw !== "string" || raw.trim() === "") return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is { id?: unknown; name: string } => typeof x?.name === "string")
      .map((x) => ({ id: typeof x.id === "number" ? x.id : null, name: x.name }));
  } catch {
    return [...raw.matchAll(NAMED_REF_FALLBACK)].map((m) => ({ id: Number(m[2]), name: cleanName(m[1] ?? "") }));
  }
}

/** Read-only transformer: TEXT column holding a JSON array of `{id, name}`. */
export const namedRefsTransformer: ValueTransformer = {
  from: parseNamedRefs,
  to: (value: NamedRef[] | null) => (value == null ? null : JSON.stringify(value)),
};

/** Coerces empty strings (present in the source data) to null and numeric text to numbers. */
export const nullableNumberTransformer: ValueTransformer = {
  from: (value: unknown) => {
    if (value === null || value === undefined || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  },
  to: (value: number | null) => value,
};

/** Coerces empty strings to null. */
export const nullableStringTransformer: ValueTransformer = {
  from: (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value : null),
  to: (value: string | null) => value,
};
