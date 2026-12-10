import { describe, expect, it } from "vitest";
import { nullableNumberTransformer, nullableStringTransformer, parseNamedRefs } from "../../src/entities/transformers.js";

describe("parseNamedRefs", () => {
  it("parses valid JSON arrays", () => {
    expect(parseNamedRefs('[{"id": 18, "name": "Drama"}, {"id": 80, "name": "Crime"}]')).toEqual([
      { id: 18, name: "Drama" },
      { id: 80, name: "Crime" },
    ]);
  });

  it("recovers names from malformed JSON in the source data", () => {
    const raw = '[{"name": "Fox TV", "id": 1}, {"name": "D"Angelo-Bullock-Allen Productions", "id": 57712}]';
    expect(parseNamedRefs(raw)).toEqual([
      { id: 1, name: "Fox TV" },
      { id: 57712, name: 'D"Angelo-Bullock-Allen Productions' },
    ]);
  });

  it("decodes Python-style \\x escapes and trims names in malformed rows", () => {
    const raw = '[{"name": "\\xa0Check Entertainment", "id": 8054}, {"name": "G.C. Pix\\xa0", "id": 9}]';
    expect(parseNamedRefs(raw)).toEqual([
      { id: 8054, name: "Check Entertainment" },
      { id: 9, name: "G.C. Pix" },
    ]);
  });

  it.each([null, undefined, "", "   ", "{}"])("returns [] for %j", (raw) => {
    expect(parseNamedRefs(raw)).toEqual([]);
  });
});

describe("nullable transformers", () => {
  it("maps empty strings to null", () => {
    expect(nullableNumberTransformer.from("")).toBeNull();
    expect(nullableStringTransformer.from("")).toBeNull();
  });
  it("keeps real values", () => {
    expect(nullableNumberTransformer.from(98)).toBe(98);
    expect(nullableNumberTransformer.from("98.5")).toBe(98.5);
    expect(nullableStringTransformer.from("en")).toBe("en");
  });
});
