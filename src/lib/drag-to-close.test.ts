import { describe, expect, it } from "vitest";
import { sheetOffset, shouldClose } from "./drag-to-close";

describe("shouldClose", () => {
  it("a long pull closes, however slow", () => {
    expect(shouldClose(200, 2000)).toBe(true);
  });

  it("a short quick flick closes", () => {
    expect(shouldClose(100, 80)).toBe(true);
  });

  it("a short slow pull springs back", () => {
    expect(shouldClose(150, 600)).toBe(false);
  });

  it("a tiny twitch never closes, even if fast", () => {
    expect(shouldClose(50, 5)).toBe(false);
  });
});

describe("sheetOffset", () => {
  it("does not move before the finger passes the start zone", () => {
    expect(sheetOffset(10)).toBe(0);
  });

  it("then follows the finger a little slower", () => {
    expect(sheetOffset(112)).toBe(80);
  });
});
