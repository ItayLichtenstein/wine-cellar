import { describe, expect, it } from "vitest";
import { CATALOG, capacityGroups, estimateShelves, type ModelSpec } from "./fridge-catalog";
import { CATALOG_ABROAD } from "./fridge-catalog-abroad";
import { LIMITS, fridgeCapacity } from "./fridge-layout";

const all = [...CATALOG, ...CATALOG_ABROAD].flatMap((b) => b.models.map((m) => ({ brand: b.brand, ...m })));

describe("fridge catalog", () => {
  it("every model's layout adds up to exactly its published capacity", () => {
    for (const m of all) {
      expect(fridgeCapacity(estimateShelves(m)), `${m.brand} ${m.model}`).toBe(m.capacity);
    }
  });

  it("every layout fits the limits create_fridge enforces", () => {
    for (const m of all) {
      const shelves = estimateShelves(m);
      expect(shelves.length).toBeLessThanOrEqual(LIMITS.shelves.max);
      for (const s of shelves) {
        expect(s.zones.length).toBeGreaterThanOrEqual(LIMITS.zonesPerShelf.min);
        for (const z of s.zones) {
          expect(z.capacity, `${m.model}`).toBeGreaterThanOrEqual(LIMITS.capacity.min);
          expect(z.capacity, `${m.model}`).toBeLessThanOrEqual(LIMITS.capacity.max);
        }
      }
    }
  });

  it("model names are unique within a brand and sources are https", () => {
    for (const b of [...CATALOG, ...CATALOG_ABROAD]) {
      const names = b.models.map((m) => m.model);
      expect(new Set(names).size).toBe(names.length);
      for (const m of b.models) expect(m.source).toMatch(/^https:\/\//);
    }
  });
});

describe("estimateShelves", () => {
  const spec = (s: Partial<ModelSpec>): ModelSpec => ({ model: "X", capacity: 0, shelves: 1, source: "https://x", ...s });

  it("7 shelves + bottom, 75 bottles (SU-75B): 9 per shelf in staggered rows, 12 in a two-layer pile", () => {
    const shelves = estimateShelves(spec({ capacity: 75, shelves: 7, bottom: true }));
    expect(shelves).toHaveLength(8);
    expect(shelves[0].zones.map((z) => z.capacity)).toEqual([5, 4]);
    expect(shelves[7].zones.map((z) => [z.kind, z.capacity])).toEqual([["stack", 6], ["stack", 6]]);
  });

  it("without a bottom, the lowest shelves take the remainder", () => {
    const shelves = estimateShelves(spec({ capacity: 34, shelves: 6 }));
    expect(shelves.map((s) => s.zones.reduce((n, z) => n + z.capacity, 0))).toEqual([5, 5, 6, 6, 6, 6]);
  });

  it("known numbers per shelf are used as they are, and the last one is the pile", () => {
    const shelves = estimateShelves(spec({ capacity: 46, shelves: 5, bottom: true, perShelf: [8, 8, 8, 8, 8, 6] }));
    expect(shelves.map((s) => s.zones.map((z) => z.capacity))).toEqual([[4, 4], [4, 4], [4, 4], [4, 4], [4, 4], [3, 3]]);
    expect(shelves[5].zones[0].kind).toBe("stack");
    const noPile = estimateShelves(spec({ capacity: 11, shelves: 3, perShelf: [3, 4, 4] }));
    expect(noPile.map((s) => s.zones)).toMatchObject([[{ kind: "row", capacity: 3 }], [{ capacity: 4 }], [{ capacity: 4 }]]);
  });

  it("small shelves stay a single row; standing bottles get their own row", () => {
    const shelves = estimateShelves(spec({ capacity: 12, shelves: 4, standing: 4 }));
    expect(shelves[0].zones).toEqual([{ kind: "row", capacity: 2, label: "שורה" }]);
    expect(shelves.at(-1)?.zones[0]).toMatchObject({ capacity: 4, label: "בקבוקים עומדים" });
  });
});

describe("capacityGroups", () => {
  it("one entry per bottle count, smallest first, covering every model of the brand", () => {
    for (const b of CATALOG) {
      const groups = capacityGroups(b.brand);
      const counts = groups.map((g) => g.capacity);
      expect(counts).toEqual([...new Set(counts)].sort((x, y) => x - y));
      expect(groups.flatMap((g) => g.models)).toHaveLength(b.models.length);
      for (const g of groups) for (const m of g.models) expect(m.capacity).toBe(g.capacity);
    }
  });
  it("is empty for a brand not in the catalog", () => {
    expect(capacityGroups("אחר")).toEqual([]);
  });
});

describe("the catalog abroad", () => {
  it("draws a fridge for every brand: none is a name alone", () => {
    for (const b of CATALOG_ABROAD) expect(b.models.length, b.brand).toBeGreaterThan(0);
  });
  it("has no Hebrew, and its brands are in alphabetical order", () => {
    expect(JSON.stringify(CATALOG_ABROAD)).not.toMatch(/[֐-׿]/);
    const names = CATALOG_ABROAD.map((b) => b.brand);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
  });
  it("capacityGroups reads the catalog it is given", () => {
    expect(capacityGroups("EdgeStar", CATALOG_ABROAD).map((g) => [g.capacity, g.models.length])).toEqual([[18, 1], [46, 2], [141, 1]]);
    expect(capacityGroups("EdgeStar")).toEqual([]);
  });
});
