import { describe, expect, it } from "vitest";
import { FRONT_LABEL, SHELF_PRESETS } from "./fridge-layout";
import { ARRANGEMENTS, arrange, arrangementOf, hasLevels, levelOffsets, maxLevels, planBottles, setLevels, setParts, shelfParts, type LevelZone } from "./shelf-levels";

const row = (capacity: number, label = "שורה", id?: string): LevelZone => ({ ...(id && { id }), kind: "row", capacity, label });
const stack = (capacity: number, label: string, id?: string): LevelZone => ({ ...(id && { id }), kind: "stack", capacity, label });
const shape = (zones: LevelZone[]) => zones.map((z) => [z.kind, z.capacity, z.label]);
const bottles = (n: number, name: string) => Array.from({ length: n }, (_, i) => ({ id: `${name}${i + 1}`, slot: i + 1 }));

describe("shelfParts", () => {
  it("tells a pile of 3 from the pile of 2 in front of it", () => {
    const zones = setLevels([...SHELF_PRESETS.twoStacks.make(6).zones], 0, 3);
    expect(shelfParts(zones)).toEqual([[0, 1, 2], [3, 4]]);
  });
  it("reads every shelf type there is today, and unlabelled piles as pairs", () => {
    expect(shelfParts(SHELF_PRESETS.twoRows.make(5).zones)).toEqual([[0], [1]]);
    expect(shelfParts(SHELF_PRESETS.twoStacks.make(5).zones)).toEqual([[0, 1], [2, 3]]);
    expect(shelfParts(SHELF_PRESETS.stacksAndRow.make(5).zones)).toEqual([[0, 1], [2]]);
    expect(shelfParts([{ kind: "stack" }, { kind: "stack" }, { kind: "stack" }])).toEqual([[0, 1], [2]]);
  });
  it("the old stacks-and-row type has no levels to edit", () => {
    expect(hasLevels(SHELF_PRESETS.stacksAndRow.make(5).zones)).toBe(false);
    for (const p of ["twoRows", "oneRow", "doubleStack", "twoStacks"] as const) expect(hasLevels(SHELF_PRESETS[p].make(5).zones)).toBe(true);
  });
});

describe("setLevels", () => {
  it("turns a row into a pile and back, keeping its zone", () => {
    const pile = setLevels([row(6, "אחורי", "a"), row(6, "קדמי", "b")], 0, 3);
    expect(shape(pile)).toEqual([["stack", 4, "אחורית עליונה"], ["stack", 5, "אחורית אמצעית"], ["stack", 6, "אחורית תחתונה"], ["row", 6, "קדמי"]]);
    expect(pile[2].id).toBe("a");
    expect(shape(setLevels(pile, 0, 1))).toEqual([["row", 6, "אחורי"], ["row", 6, "קדמי"]]);
  });
  it("splits a long row between the levels", () => {
    expect(setLevels([row(16)], 0, 2).map((z) => z.capacity)).toEqual([8, 9]);
  });
  it("never passes 3 levels or 6 zones on a shelf", () => {
    expect(setLevels([row(6)], 0, 9)).toHaveLength(3);
    const full = [...SHELF_PRESETS.twoStacks.make(6).zones, row(2, FRONT_LABEL)];
    expect(maxLevels(full, 0)).toBe(3);
    expect(maxLevels(setLevels(full, 0, 3), 1)).toBe(2);
  });
  it("keeps the row across the front last", () => {
    expect(setLevels([row(6), row(2, FRONT_LABEL, "f")], 0, 2).at(-1)).toMatchObject({ id: "f", label: FRONT_LABEL });
  });
});

describe("setParts", () => {
  it("adds a back row behind what is there, and takes it away", () => {
    const two = setParts([row(5, "שורה", "a")], 2);
    expect(shape(two)).toEqual([["row", 5, "אחורי"], ["row", 5, "קדמי"]]);
    expect(two[1].id).toBe("a");
    expect(shape(setParts(two, 1))).toEqual([["row", 5, "שורה"]]);
  });
});

describe("levelOffsets", () => {
  // Each bottle must rest between two below: neighbours differ by an odd number of half bottles.
  it.each([
    [[4, 5, 6], [2, 1, 0]],
    [[6, 6], [1, 0]],
    [[6, 5], [0, 1]],
    [[6, 5, 6], [0, 1, 0]], // 6 on top of 5
    [[6, 6, 6], [0, 1, 0]],
  ])("%j → %j", (capacities, offsets) => {
    expect(levelOffsets(capacities)).toEqual(offsets);
  });
  it("rests every level in the grooves, whatever the numbers", () => {
    for (let a = 1; a <= 8; a++) for (let b = 1; b <= 8; b++) for (let c = 1; c <= 8; c++) {
      const [x, y, z] = levelOffsets([a, b, c]);
      expect(Math.abs(x - y) % 2).toBe(1);
      expect(Math.abs(y - z) % 2).toBe(1);
      expect(Math.min(x, y, z)).toBe(0);
    }
  });
});

describe("planBottles", () => {
  it("nothing moves when only levels are added to a pile", () => {
    const before = [{ id: "u", kind: "stack" as const, bottles: bottles(5, "u") }, { id: "l", kind: "stack" as const, bottles: bottles(6, "l") }];
    const after = setLevels(setParts([stack(5, "שכבה עליונה", "u"), stack(6, "שכבה תחתונה", "l")], 2), 0, 3);
    expect(planBottles(before, [after])).toEqual({ places: [], leaving: 0 });
  });
  it("a row of 16 becomes a pile of 6+5+5 and every bottle stays", () => {
    const before = [{ id: "a", kind: "row" as const, bottles: bottles(16, "a") }];
    const after = setLevels([row(16, "שורה", "a")], 0, 3).map((z, i) => ({ ...z, capacity: [5, 5, 6][i] }));
    const { places, leaving } = planBottles(before, [after]);
    expect(leaving).toBe(0);
    expect([1, 2, 3].map((z) => places.filter((p) => p.zone === z).length)).toEqual([5, 5, 6]);
    expect(places.find((p) => p.bottle === "a1")?.zone).toBe(3);
  });
  it("a smaller level moves only the bottle past its end, to a place that is free", () => {
    const before = [{ id: "u", kind: "stack" as const, bottles: [{ id: "x", slot: 1 }, { id: "y", slot: 6 }] }, { id: "l", kind: "stack" as const, bottles: bottles(6, "l") }];
    const { places, leaving } = planBottles(before, [[stack(5, "שכבה עליונה", "u"), stack(6, "שכבה תחתונה", "l")]]);
    expect(leaving).toBe(0);
    expect(places.filter((p) => p.zone === 1)).toEqual([{ bottle: "x", shelf: 1, zone: 1, slot: 1 }, { bottle: "y", shelf: 1, zone: 1, slot: 2 }]);
  });
  it("a level taken off gives its bottles to the free places below, the rest leave", () => {
    const before = [{ id: "u", kind: "stack" as const, bottles: bottles(3, "u") }, { id: "l", kind: "stack" as const, bottles: bottles(4, "l") }];
    const after = setLevels([stack(5, "שכבה עליונה", "u"), stack(6, "שכבה תחתונה", "l")], 0, 1);
    const { places, leaving } = planBottles(before, [after]);
    expect(leaving).toBe(1);
    expect(places.map((p) => p.slot)).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it("one row deep and back to two leaves every bottle in the fridge, the back ones at the back", () => {
    const before = [{ id: "b", kind: "row" as const, bottles: bottles(6, "b") }, { id: "f", kind: "row" as const, bottles: bottles(6, "f") }];
    const after = setParts(setParts([row(6, "אחורי", "b"), row(6, "קדמי", "f")], 1), 2);
    const { places, leaving } = planBottles(before, [after]);
    expect(leaving).toBe(0);
    expect(places.map((p) => [p.bottle, p.zone, p.slot])).toEqual([1, 2, 3, 4, 5, 6].map((n) => [`b${n}`, 1, n]));
  });
  it("uses free places elsewhere on the shelf before a bottle leaves", () => {
    const before = [{ id: "p", kind: "stack" as const, bottles: bottles(9, "p") }];
    const { places, leaving } = planBottles(before, [[row(5, "אחורי"), { ...row(5, "קדמי"), from: ["p"] }]]);
    expect(leaving).toBe(0);
    expect([1, 2].map((z) => places.filter((p) => p.zone === z).length)).toEqual([4, 5]);
  });
  it("a shorter row lets its last bottles out; a removed shelf all of them", () => {
    const before = [{ id: "a", kind: "row" as const, bottles: bottles(5, "a") }, { id: "b", kind: "row" as const, bottles: bottles(2, "b") }];
    expect(planBottles(before, [[row(3, "שורה", "a")]])).toEqual({ places: [], leaving: 4 });
  });
});

describe("arrange", () => {
  const kinds = Object.keys(ARRANGEMENTS) as (keyof typeof ARRANGEMENTS)[];
  it("every arrangement becomes every other, and no bottle is forgotten", () => {
    for (const from of kinds) for (const to of kinds) {
      const zones = arrange([row(5, "שורה", "a"), { ...row(2, FRONT_LABEL, "f") }], ARRANGEMENTS[from]).map((z, i) => ({ ...z, id: `z${i}`, from: undefined }));
      const next = arrange(zones, ARRANGEMENTS[to]);
      expect(arrangementOf(next), `${from} → ${to}`).toBe(to);
      expect(next.at(-1)?.label).toBe(FRONT_LABEL);
      // Every zone there was is still there, or left its bottles to another.
      expect(next.flatMap((z) => [z.id, ...(z.from ?? [])]).filter(Boolean).sort()).toEqual(zones.map((z) => z.id).sort());
    }
  });
  it("names a shelf the form does not offer, and can arrange it too", () => {
    const old = SHELF_PRESETS.stacksAndRow.make(5).zones.map((z, i) => ({ ...z, id: `z${i}` }));
    expect(arrangementOf(old)).toBe("stacksAndRow");
    expect(arrangementOf(arrange([row(5)], [3, 2]))).toBe("other");
    expect(arrange(old, [1])[0].from).toEqual(["z0", "z1", "z2"]);
  });
});
