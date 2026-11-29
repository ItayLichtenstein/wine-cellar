import { describe, expect, it } from "vitest";
import { yearRangeText } from "./year-range";

const words = { fromYear: (y: number) => `from ${y}`, untilYear: (y: number) => `until ${y}` };

describe("yearRangeText", () => {
  it("both ends: a range", () => {
    expect(yearRangeText(2021, 2027, words)).toBe("2021–2027");
  });
  it("one end: words, never a question mark", () => {
    expect(yearRangeText(null, 2027, words)).toBe("until 2027");
    expect(yearRangeText(2021, null, words)).toBe("from 2021");
  });
  it("nothing known: nothing shown", () => {
    expect(yearRangeText(null, null, words)).toBe("");
  });
});
