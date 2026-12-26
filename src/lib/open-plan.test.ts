import { describe, expect, it } from "vitest";
import { drinkState } from "./drink-state";
import { openYear, planWindow, type OpenPlan } from "./open-plan";

const stateOf = (plan: OpenPlan, year: number) => {
  const { from, to } = planWindow(plan, 2026);
  return drinkState({ drinkFrom: from ?? null, drinkTo: to ?? null }, year);
};

describe("planWindow", () => {
  it("gives each plan its own colour", () => {
    expect(["soon", "years", "long", "unsure"].map((p) => stateOf(p as OpenPlan, 2026))).toEqual(["soon", "near", "young", "none"]);
  });
  it("a bottle to open soon, added in December, is not past its window in January", () => {
    expect(stateOf("soon", 2027)).toBe("now");
  });
});

describe("openYear", () => {
  it("says from when for a bottle that waits, until when for one that is ready", () => {
    expect(openYear({ state: "young", drinkFrom: 2031, drinkTo: null })).toEqual({ from: 2031 });
    expect(openYear({ state: "soon", drinkFrom: 2026, drinkTo: 2027 })).toEqual({ until: 2027 });
  });
  it("says nothing for a bottle past its window, or without one", () => {
    expect(openYear({ state: "past", drinkFrom: 2015, drinkTo: 2020 })).toBeNull();
    expect(openYear({ state: "none" })).toBeNull();
  });
});
