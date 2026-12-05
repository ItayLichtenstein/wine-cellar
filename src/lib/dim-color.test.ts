import { describe, expect, it } from "vitest";
import { dimColor } from "./dim-color";

describe("dimColor", () => {
  it("is the colour under black at 50%", () => {
    expect(dimColor("#2a0b12")).toBe("#150609");
    expect(dimColor("#FFFFFF")).toBe("#808080");
    expect(dimColor("#000000")).toBe("#000000");
  });
  it("reads the rgb() a browser computes", () => {
    expect(dimColor("rgb(42, 11, 18)")).toBe("#150609");
    expect(dimColor("rgba(42, 11, 18, 1)")).toBe("#150609");
  });
  it("leaves what it cannot read as it is, a see-through colour too", () => {
    expect(dimColor("rgba(0, 0, 0, 0)")).toBe("rgba(0, 0, 0, 0)");
    expect(dimColor("red")).toBe("red");
    expect(dimColor("")).toBe("");
  });
});
