import { describe, expect, it } from "vitest";
import { looksSafe, orphanLabels } from "./orphan-labels";

const now = new Date("2026-12-10T00:00:00Z");
const old = "2026-12-01T00:00:00Z";

describe("orphanLabels", () => {
  it("finds an old file that nothing uses", () => {
    expect(orphanLabels([{ path: "c/a.webp", createdAt: old }], new Set(), "", now)).toEqual(["c/a.webp"]);
  });
  it("keeps a file a wine uses", () => {
    expect(orphanLabels([{ path: "c/a.webp", createdAt: old }], new Set(["c/a.webp"]), "", now)).toEqual([]);
  });
  it("keeps a file a draft mentions (an AI change that can still be undone)", () => {
    expect(orphanLabels([{ path: "c/a.webp", createdAt: old }], new Set(), '{"path":"c/a.webp"}', now)).toEqual([]);
  });
  it("keeps a new file (its wine row may not be saved yet)", () => {
    expect(orphanLabels([{ path: "c/a.webp", createdAt: "2026-12-09T00:00:00Z" }], new Set(), "", now)).toEqual([]);
  });
});

describe("looksSafe", () => {
  it("allows a few deletions, or under half the files", () => {
    expect(looksSafe(3, 3)).toBe(true);
    expect(looksSafe(100, 40)).toBe(true);
  });
  it("refuses when most of many files look unused", () => {
    expect(looksSafe(100, 60)).toBe(false);
  });
});

