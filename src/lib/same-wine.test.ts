import { describe, expect, it } from "vitest";
import { findSameWine, findSameWinery, soundKey } from "./same-wine";

describe("soundKey", () => {
  it("Hebrew and English spellings of one name meet", () => {
    expect(soundKey("Vortman", true)).toBe(soundKey("ורטמן", true));
    expect(soundKey("Petit Shfeya")).toBe(soundKey("פטי שפיה"));
    expect(soundKey("Domaine du Castel", true)).toBe(soundKey("קסטל", true));
    expect(soundKey("Tel Winery", true)).toBe(soundKey("יקב תל", true));
    expect(soundKey("Eliad")).toBe(soundKey("אליעד"));
    expect(soundKey("Carignan")).toBe(soundKey("קריניאן"));
    expect(soundKey("Bourgogne")).toBe(soundKey("בורגון"));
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
  it("finds it when the cellar writes the winery both ways (11 Dec 2026)", () => {
    const both = [
      { id: "1", winery: "וורטמן", name: "פטי שפיה" },
      { id: "2", winery: "Vortman", name: "Levant" },
      { id: "3", winery: "וורטמן", name: "קריניאן" },
    ];
    expect(findSameWine(both, "Vortman", "Carignan")?.id).toBe("3");
    expect(findSameWine(both, "ורטמן", "Petit Shfeya")?.id).toBe("1");
    expect(findSameWine(both, "Vortman", "Rosé")).toBeNull();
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
  it("nothing when it is written the same or is new", () => {
    expect(findSameWinery(cellar, "וורטמן")).toBeNull();
    expect(findSameWinery(cellar, "Castel")).toBeNull();
  });
  it("written both ways already: the spelling in the language the AI wrote", () => {
    const both = [...cellar, { winery: "Vortman" }];
    expect(findSameWinery(both, "ורטמן")).toBe("וורטמן");
    expect(findSameWinery(both, "Wortman")).toBe("Vortman");
    expect(findSameWinery([...both, { winery: "Vortmann" }], "Wortman")).toBeNull();
  });
});

describe("the same words in another order", () => {
  const cellar = [
    { winery: "Domaine Santa Duc", name: "Vacqueyras Les Aubes" },
    { winery: "Poderi Aldo Conterno", name: "Conca Tre Pile Barbera d'Alba" },
    { winery: "Santa Duc", name: "Cuvée 1 Rouge" },
  ];
  it("is one wine (15 Dec 2026: both were entered twice)", () => {
    expect(findSameWine(cellar, "Domaine Santa Duc", "Les Aubes Vacqueyras")).toBe(cellar[0]);
    expect(findSameWine(cellar, "Poderi Aldo Conterno", "Barbera d'Alba Conca Tre Pile")).toBe(cellar[1]);
  });
  it("another word or another number is another wine", () => {
    expect(findSameWine(cellar, "Domaine Santa Duc", "Vacqueyras")).toBeNull();
    expect(findSameWine(cellar, "Santa Duc", "Rouge Cuvée 2")).toBeNull();
  });
});
