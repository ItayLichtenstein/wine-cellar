import { describe, expect, it } from "vitest";
import { dimColor } from "./dim-color";

describe("dimColor", () => {
  it("is the colour under black at 50%", () => {
    expect(dimColor("#2a0b12")).toBe("#150609");
    expect(dimColor("#FFFFFF")).toBe("#808080");
    expect(dimColor("#000000")).toBe("#000000");
  });
  it("leaves what it cannot read as it is", () => {
    expect(dimColor("red")).toBe("red");
    expect(dimColor("")).toBe("");
  });
});
