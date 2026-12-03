import { describe, expect, it } from "vitest";
import { shouldClose } from "./drag-to-close";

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
