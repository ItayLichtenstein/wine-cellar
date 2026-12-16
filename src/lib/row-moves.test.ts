import { describe, expect, it } from "vitest";
import { planTogether } from "./row-moves";

const bottle = (id: string, title: string, slot: number | null) => ({ id, title, year: 2020, slot });
const fridge = {
  name: "Big",
  shelves: [
    {
      zones: [
        { id: "back", kind: "row" as const, capacity: 3, label: "אחורי", bottles: [bottle("a", "W – A", 1), bottle("b", "W – B", 2)] },
        { id: "front", kind: "row" as const, capacity: 3, label: "קדמי", bottles: [bottle("c", "W – C", 1), bottle("d1", "W – D", 2), bottle("d2", "W – D", 3)] },
      ],
    },
  ],
};
const at = (zone: number, slot: number | null) => ({ fridge: "", shelf: 1, zone, slot });
const move = (name: string, from: ReturnType<typeof at> | null, to: ReturnType<typeof at>) => ({ winery: "W", name, year: 2020, at: from, to });

describe("planTogether", () => {
  it("swaps two rows in one step, with two bottles of one wine", () => {
    const r = planTogether([fridge], [], [move("A", at(1, 1), at(2, 1)), move("B", at(1, 2), at(2, 2)), move("C", at(2, 1), at(1, 1)), move("D", at(2, 2), at(1, 2)), move("D", at(2, 3), at(1, 3))]);
    expect(r?.moves.map((p) => `${p.bottle}>${p.zone}.${p.slot}`)).toEqual(["a>front.1", "b>front.2", "c>back.1", "d1>back.2", "d2>back.3"]);
    expect(r?.back.map((p) => `${p.bottle}>${p.zone}.${p.slot}`)).toEqual(["a>back.1", "b>back.2", "c>front.1", "d1>front.2", "d2>front.3"]);
  });
  it("a bottle named without its place never takes one named with it", () => {
    const r = planTogether([fridge], [], [move("D", null, at(2, 2)), move("D", at(2, 2), at(2, 3))]);
    expect(r?.moves).toEqual([{ bottle: "d2", zone: "front", slot: 2 }, { bottle: "d1", zone: "front", slot: 3 }]); // in the list's order
  });
  it("a bottle from outside takes the place another one leaves, never its twin from inside", () => {
    const loose = [{ id: "d3", title: "W – D", year: 2020, status: "unplaced" as const }];
    expect(planTogether([fridge], loose, [move("D", null, at(2, 1)), move("C", at(2, 1), at(1, 3))])).toEqual({
      moves: [{ bottle: "d3", zone: "front", slot: 1 }, { bottle: "c", zone: "back", slot: 3 }],
      back: [{ bottle: "d3", zone: null, slot: null }, { bottle: "c", zone: "front", slot: 1 }],
    });
    expect(planTogether([fridge], loose, [move("D", at(2, 2), at(2, 1)), move("C", at(2, 1), at(2, 2))])).not.toBeNull();
  });
  it("one goes out of the fridge and another takes its place, in one step", () => {
    const out = { fridge: "", shelf: 0, zone: 1, slot: null };
    expect(planTogether([fridge], [], [move("B", at(1, 2), at(1, 1)), move("A", null, out)])).toEqual({
      moves: [{ bottle: "b", zone: "back", slot: 1 }, { bottle: "a", zone: null, slot: null }],
      back: [{ bottle: "b", zone: "back", slot: 2 }, { bottle: "a", zone: "back", slot: 1 }],
    });
  });
  it("swaps bottles by their places inside a pile; one sent to the pile with no slot takes a free one", () => {
    const pile = { name: "P", shelves: [{ zones: [{ id: "top", kind: "stack" as const, capacity: 2, label: "", bottles: [bottle("a", "W – A", 1)] }, { id: "low", kind: "stack" as const, capacity: 3, label: "", bottles: [bottle("b", "W – B", 1), bottle("c", "W – C", 2)] }] }] };
    expect(planTogether([pile], [], [move("B", at(2, 1), at(2, 2)), move("C", at(2, 2), at(2, 1))])?.moves.map((m) => m.slot)).toEqual([2, 1]);
    expect(planTogether([pile], [], [move("A", null, at(2, null)), move("B", null, at(1, 1))])?.moves.map((m) => `${m.zone}.${m.slot}`)).toEqual(["low.1", "top.1"]);
  });
  it("works between two fridges", () => {
    const other = { name: "Small", shelves: [{ zones: [{ id: "s", kind: "row" as const, capacity: 1, label: "", bottles: [bottle("x", "W – X", 1)] }] }] };
    const place = (f: string, slot: number) => ({ fridge: f, shelf: 1, zone: 1, slot });
    expect(planTogether([fridge, other], [], [move("X", place("Small", 1), place("Big", 1)), move("A", place("Big", 1), place("Small", 1))])?.moves).toEqual([
      { bottle: "x", zone: "back", slot: 1 },
      { bottle: "a", zone: "s", slot: 1 },
    ]);
  });
  it("leaves plain moves, and lists it cannot do at once, to run one by one", () => {
    expect(planTogether([fridge], [], [move("A", at(1, 1), at(1, 3)), move("B", at(1, 2), at(1, 1))])).not.toBeNull(); // B takes A's place
    expect(planTogether([fridge], [], [move("A", at(1, 1), at(1, 3))])).toBeNull();
    expect(planTogether([fridge], [], [move("A", at(1, 1), at(2, 2)), move("C", at(2, 1), at(1, 1))])).toBeNull(); // d1 stays at 2
    expect(planTogether([fridge], [], [move("A", at(1, 1), at(2, 1)), move("C", at(2, 1), at(2, 1))])).toBeNull();
    // The old way to swap: through a free slot, in list order.
    expect(planTogether([fridge], [], [move("A", at(1, 1), at(1, 3)), move("B", at(1, 2), at(1, 1)), move("A", at(1, 3), at(1, 2))])).toBeNull();
  });
});
