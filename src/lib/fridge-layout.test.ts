import { describe, expect, it } from "vitest";
import { shelfDrawing } from "@/components/fridge-preview";
import { CHOOSABLE_PRESETS, FRONT_LABEL, LIMITS, frontZone, withoutFront, SHELF_PRESETS, bottlesIn, clamp, fridgeCapacity, shelfCapacity } from "./fridge-layout";

describe("shelf presets", () => {
  it("every preset stays within the database limits", () => {
    for (const preset of Object.values(SHELF_PRESETS)) {
      const shelf = preset.make(8);
      expect(shelf.zones.length).toBeGreaterThanOrEqual(LIMITS.zonesPerShelf.min);
      expect(shelf.zones.length).toBeLessThanOrEqual(LIMITS.zonesPerShelf.max);
      for (const zone of shelf.zones) {
        expect(zone.capacity).toBeGreaterThanOrEqual(LIMITS.capacity.min);
        expect(zone.capacity).toBeLessThanOrEqual(LIMITS.capacity.max);
        expect(["row", "stack"]).toContain(zone.kind);
      }
    }
  });

  it("a pile is two stack layers, the upper one a bottle shorter", () => {
    const shelf = SHELF_PRESETS.doubleStack.make(6);
    expect(shelf.zones.map((z) => [z.kind, z.capacity])).toEqual([["stack", 5], ["stack", 6]]);
  });

  it("stacks-and-row keeps a 2-slot front row", () => {
    const shelf = SHELF_PRESETS.stacksAndRow.make(8);
    expect(shelf.zones.at(-1)).toMatchObject({ kind: "row", capacity: 2 });
  });
});

describe("capacity", () => {
  it("adds up zones and shelves", () => {
    const twoRows = SHELF_PRESETS.twoRows.make(5); // 10
    const stack = SHELF_PRESETS.doubleStack.make(4); // 3 + 4
    expect(shelfCapacity(twoRows)).toBe(10);
    expect(fridgeCapacity([twoRows, twoRows, stack])).toBe(27);
  });
});

describe("clamp", () => {
  it.each([
    [5, 1, 10, 5],
    [0, 1, 10, 1],
    [99, 1, 10, 10],
    [3.6, 1, 10, 4],
    [Number.NaN, 1, 10, 1],
  ])("clamp(%d, %d, %d) = %d", (value, min, max, expected) => {
    expect(clamp(value, min, max)).toBe(expected);
  });
});


describe("shelfDrawing", () => {
  const row = (capacity: number) => ({ kind: "row", capacity });
  const stack = (capacity: number) => ({ kind: "stack", capacity });
  const shifts = (zones: { kind: string; capacity: number }[]) => shelfDrawing(zones).map((d) => d.shift);
  it("puts a shorter row in the middle of the longer one (in half slots)", () => {
    expect(shifts([row(5), row(4)])).toEqual([0, 1]);
    expect(shifts([row(4), row(5)])).toEqual([1, 0]);
    expect(shifts([row(5), row(3)])).toEqual([0, 2]);
    expect(shifts([row(5), row(5), row(2)])).toEqual([0, 0, 3]);
  });
  it("in a pile shifts the shorter layer, or the upper one when equal", () => {
    expect(shifts([stack(5), stack(6)])).toEqual([1, 0]);
    expect(shifts([stack(6), stack(5)])).toEqual([0, 1]);
    expect(shifts([stack(6), stack(6)])).toEqual([1, 0]);
  });
  it("centres a row in front of a pile, and a pile behind a wider row", () => {
    expect(shifts([stack(5), stack(6), row(2)])).toEqual([1, 0, 4]);
    expect(shifts([stack(3), stack(4), row(6)])).toEqual([3, 2, 0]);
  });
  it("on a shelf with a pile all lines are equally wide, so they shrink alike", () => {
    const zones = [stack(5), stack(6), row(2)];
    expect(shelfDrawing(zones).map((d, i) => d.shift + 2 * zones[i].capacity + d.tail!)).toEqual([12, 12, 12]);
    expect(shelfDrawing([row(5), row(3)])[1].tail).toBeUndefined();
  });
  it("leaves equal rows and a single row alone", () => {
    expect(shifts([row(5), row(5)])).toEqual([0, 0]);
    expect(shifts([row(5)])).toEqual([0]);
  });
});

describe("CHOOSABLE_PRESETS", () => {
  it("offers rows, the pile and two piles, not the old stacks-and-row", () => {
    expect(CHOOSABLE_PRESETS).toEqual(["twoRows", "oneRow", "doubleStack", "twoStacks"]);
  });
  it("draws two piles as two pairs of layers, and a row in front stays a row", () => {
    const zones = [...SHELF_PRESETS.twoStacks.make(5).zones, { kind: "row", capacity: 3, label: FRONT_LABEL }];
    expect(shelfDrawing(zones).map((d) => d.layer)).toEqual(["upper", "lower", "upper", "lower", undefined]);
    expect(shelfDrawing(SHELF_PRESETS.twoRows.make(5).zones)[0].layer).toBeUndefined();
  });
  it("tells the back part from the front one, for the line between them, and never splits a pile", () => {
    const parts = (zones: { kind: string; capacity: number; label?: string }[]) => shelfDrawing(zones).map((d) => d.part);
    expect(parts(SHELF_PRESETS.twoRows.make(5).zones)).toEqual([0, 1]);
    expect(parts(SHELF_PRESETS.twoStacks.make(5).zones)).toEqual([0, 0, 1, 1]);
    expect(parts(SHELF_PRESETS.doubleStack.make(5).zones)).toEqual([0, 0]);
  });
  it("two piles: a back pile and a front pile, each with a top and a bottom layer", () => {
    expect(SHELF_PRESETS.twoStacks.make(5).zones).toEqual([
      { kind: "stack", capacity: 4, label: "אחורית עליונה" },
      { kind: "stack", capacity: 5, label: "אחורית תחתונה" },
      { kind: "stack", capacity: 4, label: "קדמית עליונה" },
      { kind: "stack", capacity: 5, label: "קדמית תחתונה" },
    ]);
  });
});

describe("front row", () => {
  const z = (kind: "row" | "stack", label: string) => ({ kind, capacity: 2, label });
  it("is a last row labelled בחזית, on a shelf with something behind it", () => {
    const shelf = [z("stack", "שכבה עליונה"), z("stack", "שכבה תחתונה"), z("row", FRONT_LABEL)];
    expect(frontZone(shelf)?.label).toBe(FRONT_LABEL);
    expect(withoutFront(shelf)).toHaveLength(2);
  });
  it("is not found elsewhere or alone", () => {
    expect(frontZone([z("row", FRONT_LABEL), z("row", "קדמי")])).toBeUndefined();
    expect(frontZone([z("row", FRONT_LABEL)])).toBeUndefined();
    expect(withoutFront([z("row", "שורה")])).toHaveLength(1);
  });
});

describe("bottlesIn", () => {
  it("counts the bottles in every zone of every shelf", () => {
    const shelves = [{ zones: [{ bottles: [1, 2] }, { bottles: [] }] }, { zones: [{ bottles: [3] }] }];
    expect(bottlesIn(shelves)).toBe(3);
  });

  it("is 0 for an empty fridge", () => {
    expect(bottlesIn([{ zones: [{ bottles: [] }] }])).toBe(0);
  });
});
