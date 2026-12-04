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

describe("originals of cut photos", () => {
  it("keeps the original of a photo in use or in an undoable change, and drops a lost one", () => {
    const old = "2020-01-01T00:00:00Z";
    const files = [
      { path: "c/web-a-orig.webp", createdAt: old },
      { path: "c/web-b-orig.webp", createdAt: old },
      { path: "c/web-z-orig.webp", createdAt: old },
    ];
    expect(orphanLabels(files, new Set(["c/web-a-f1-2-900-950.webp"]), '{"path":"c/web-b-f0-0-500-500.webp"}', new Date())).toEqual(["c/web-z-orig.webp"]);
  });
});
