import { describe, expect, it } from "vitest";
import { findSameWine, findSameWinery, soundKey } from "./same-wine";

describe("soundKey", () => {
  it("Hebrew and English spellings of one name meet", () => {
    expect(soundKey("Vortman", true)).toBe(soundKey("ורטמן", true));
    expect(soundKey("Petit Shfeya")).toBe(soundKey("פטי שפיה"));
    expect(soundKey("Domaine du Castel", true)).toBe(soundKey("קסטל", true));
    expect(soundKey("Tel Winery", true)).toBe(soundKey("יקב תל", true));
    expect(soundKey("Eliad")).toBe(soundKey("אליעד"));
  });
  it("different names stay apart", () => {
    expect(soundKey("Grand Vin")).not.toBe(soundKey("Petit Castel"));
    expect(soundKey("Barbera")).not.toBe(soundKey("Cabernet Franc"));
  });
});

describe("findSameWine", () => {
  const cellar = [
    { id: "1", winery: "ורטמן", name: "פטי שפיה" },
    { id: "2", winery: "Domaine du Castel", name: "Grand Vin" },
    { id: "3", winery: "Domaine du Castel", name: "Petit Castel" },
  ];
  it("finds the wine written in the other language", () => {
    expect(findSameWine(cellar, "Vortman", "Petit Shfeya")?.id).toBe("1");
    expect(findSameWine(cellar, "קסטל", "גרנד וין")?.id).toBe("2");
  });
  it("prefers the exact name and finds nothing for a new wine", () => {
    expect(findSameWine(cellar, "domaine du castel", "petit castel")?.id).toBe("3");
    expect(findSameWine(cellar, "Vortman", "Levant")).toBeNull();
    expect(findSameWine(cellar, "Castel", "Blanc du Castel")).toBeNull();
  });
});

describe("writtenTwice", () => {
  it("finds one wine entered under two spellings", async () => {
    const { writtenTwice } = await import("./same-wine");
    expect(writtenTwice([
      { winery: "ורטמן", name: "פטי שפיה" },
      { winery: "Vortman", name: "Petit Shfeya" },
      { winery: "ורטמן", name: "פטי שפיה" },
      { winery: "Vortman", name: "Levant" },
    ])).toEqual([["ורטמן – פטי שפיה", "Vortman – Petit Shfeya"]]);
  });
});


describe("findSameWinery", () => {
  const cellar = [{ winery: "וורטמן" }, { winery: "יקב תל" }, { winery: "Tzora Vineyards" }];
  it("a winery written another way is the cellar's spelling", () => {
    expect(findSameWinery(cellar, "Vortman")).toBe("וורטמן");
    expect(findSameWinery(cellar, "צרעה")).toBe("Tzora Vineyards");
  });
  it("nothing when it is written the same, is new, or is written in two ways already", () => {
    expect(findSameWinery(cellar, "וורטמן")).toBeNull();
    expect(findSameWinery(cellar, "Castel")).toBeNull();
    expect(findSameWinery([...cellar, { winery: "Vortman" }], "ורטמן")).toBeNull();
  });
});
