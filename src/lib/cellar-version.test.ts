import { describe, expect, it } from "vitest";
import { changedSince, newerTime } from "./cellar-version";

const early = "2026-12-11T12:30:00.000000+00:00";
const late = "2026-12-11T12:41:14.202598+00:00";

describe("changedSince", () => {
  it("is true only for a later change", () => {
    expect(changedSince(late, early)).toBe(true);
    expect(changedSince(early, late)).toBe(false);
    expect(changedSince(late, late)).toBe(false);
  });

  it("is false when either time is missing", () => {
    expect(changedSince(null, early)).toBe(false);
    expect(changedSince(undefined, early)).toBe(false);
    expect(changedSince(late, null)).toBe(false);
  });
});

describe("newerTime", () => {
  it("keeps the later time", () => {
    expect(newerTime(early, late)).toBe(late);
    expect(newerTime(late, early)).toBe(late);
    expect(newerTime(null, late)).toBe(late);
  });

  it("ignores a missing or unreadable time (an older message format)", () => {
    expect(newerTime(early, undefined)).toBe(early);
    expect(newerTime(early, 42)).toBe(early);
    expect(newerTime(early, "not a time")).toBe(early);
  });
});
