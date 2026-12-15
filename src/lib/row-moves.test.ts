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
    expect(r?.places.map((p) => `${p.bottle}>${p.zone}.${p.slot}`)).toEqual(["a>2.1", "b>2.2", "c>1.1", "d1>1.2", "d2>1.3"]);
  });
  it("a bottle named without its place never takes one named with it", () => {
    const r = planTogether([fridge], [], [move("D", null, at(2, 2)), move("D", at(2, 2), at(2, 3))]);
    expect(r?.places).toEqual([{ bottle: "d1", shelf: 1, zone: 2, slot: 3 }, { bottle: "d2", shelf: 1, zone: 2, slot: 2 }]);
  });
  it("never takes a bottle from inside when the same wine waits outside", () => {
    const loose = [{ id: "d3", title: "W – D", year: 2020, status: "unplaced" as const }];
    expect(planTogether([fridge], loose, [move("D", null, at(2, 1)), move("C", at(2, 1), at(1, 3))])).toBeNull();
    expect(planTogether([fridge], loose, [move("D", at(2, 2), at(2, 1)), move("C", at(2, 1), at(2, 2))])).not.toBeNull();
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
