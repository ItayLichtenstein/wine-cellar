import { describe, expect, it } from "vitest";
import { slotLabel } from "./slot-label";

describe("slotLabel", () => {
  it("keeps the larger size when every word fits", () => {
    expect(slotLabel("Opus One")).toEqual({ size: "text-[10.5px]", text: "Opus One" });
    expect(slotLabel("Château Musar")).toEqual({ size: "text-[10.5px]", text: "Château Musar" });
    expect(slotLabel("ירדן קברנה")).toEqual({ size: "text-[10.5px]", text: "ירדן קברנה" });
  });
  it("uses the smaller size for a word that fits only there", () => {
    expect(slotLabel("Sassicaia")).toEqual({ size: "text-[9px]", text: "Sassicaia" });
  });
  it("cuts a word too long even for the smaller size, never splits it", () => {
    expect(slotLabel("Barbaresco Sorì San Lorenzo")).toEqual({ size: "text-[9px]", text: "Barbares… Sorì San Lorenzo" });
  });
  it("copes with an empty name", () => {
    expect(slotLabel("")).toEqual({ size: "text-[10.5px]", text: "" });
  });
});
