import { describe, expect, it } from "vitest";
import { TAB_RED } from "./app-icon";

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Safari frames a tab icon that is too close to the tab bar's colour in white.
describe("the tab icon's red", () => {
  it("stands out from Safari's dark tab bar over the app (measured on a screenshot)", () => {
    expect(contrast(TAB_RED, "#57373e")).toBeGreaterThan(2.4);
  });
  it("stands out from the light theme's bar", () => {
    expect(contrast(TAB_RED, "#ecd3ce")).toBeGreaterThan(2.4);
  });
});
