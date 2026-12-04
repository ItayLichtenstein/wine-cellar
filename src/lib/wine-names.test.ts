import { describe, expect, it } from "vitest";
import { countryName, grapeNames, nameKey } from "./wine-names";
import { GRAPES } from "./grape-names";

describe("countryName", () => {
  it("shows a country in the reader's language, whichever language it was saved in", () => {
    expect(countryName("ספרד", "en")).toBe("Spain");
    expect(countryName("Spain", "he")).toBe("ספרד");
    expect(countryName("ישראל", "en")).toBe("Israel");
    expect(countryName("Israel", "en")).toBe("Israel");
    // Already in the reader's language: as typed.
    expect(countryName("Scotland", "en")).toBe("Scotland");
    expect(countryName("גאורגיה", "en")).toBe("Georgia");
  });
  it("reads geresh, apostrophe, quotes and case alike", () => {
    expect(countryName("צ'ילה", "en")).toBe("Chile");
    expect(countryName("צ׳ילה", "en")).toBe("Chile");
    expect(countryName('ארה"ב', "en")).toBe("United States");
    expect(countryName("ארה״ב", "en")).toBe("United States");
    expect(countryName("usa", "he")).toBe("ארצות הברית");
    expect(countryName("FRANCE", "he")).toBe("צרפת");
  });
  it("knows wine places that are not states, and forgives one typo", () => {
    expect(countryName("Scotland", "he")).toBe("סקוטלנד");
    expect(countryName("איטלייה", "en")).toBe("Italy");
    expect(countryName("Argentinia", "he")).toBe("ארגנטינה");
  });
  it("leaves what it does not know as typed", () => {
    expect(countryName("Atlantis", "he")).toBe("Atlantis");
    expect(countryName("", "en")).toBe("");
    expect(countryName(null, "en")).toBe("");
  });
});

describe("grapeNames", () => {
  it("translates one grape both ways", () => {
    expect(grapeNames("טמפרניו", "en")).toBe("Tempranillo");
    expect(grapeNames("Tempranillo", "he")).toBe("טמפרניו");
    expect(grapeNames("סנג'ובזה", "en")).toBe("Sangiovese");
    expect(grapeNames("Mourvèdre", "he")).toBe(grapeNames("Mourvedre", "he"));
  });
  it("keeps a name already in the reader's language as typed (the user's spelling, the label's local name)", () => {
    expect(grapeNames("Garnacha, Mazuelo", "en")).toBe("Garnacha, Mazuelo");
    expect(grapeNames("ספרבי", "he")).toBe("ספרבי");
    expect(grapeNames("Garnacha, Mazuelo", "he")).toBe("גרנאש, קריניאן");
  });
  it("reads the short ways people write Cabernet Sauvignon", () => {
    for (const v of ["ק.ס", "ק.ס.", 'ק"ס', "ק״ס", "קברנה", "קברנה-סוביניון", "קברנה סוויניון"]) expect(grapeNames(v, "en")).toBe("Cabernet Sauvignon");
    for (const v of ["Cab Sav", "CS", "cabernet sauvignon", "Cabernet"]) expect(grapeNames(v, "he")).toBe("קברנה סוביניון");
    // An abbreviation is spelled out in its own language too.
    expect(grapeNames("ק.ס", "he")).toBe("קברנה סוביניון");
    expect(grapeNames("CS, PV", "en")).toBe("Cabernet Sauvignon, Petit Verdot");
  });
  it("forgives a small typo, but never guesses between two grapes", () => {
    expect(grapeNames("קברנה סוביניוו", "en")).toBe("Cabernet Sauvignon");
    expect(grapeNames("Chardonay", "he")).toBe("שרדונה");
    expect(grapeNames("Syrha", "he")).toBe("סירה");
  });
  it("translates every grape of a blend and keeps shares, brackets and separators", () => {
    expect(grapeNames("קברנה סוביניון, מרלו, פטי ורדו", "en")).toBe("Cabernet Sauvignon, Merlot, Petit Verdot");
    expect(grapeNames("נביולו 70%, ברברה 30%", "en")).toBe("Nebbiolo 70%, Barbera 30%");
    expect(grapeNames("Cabernet Sauvignon 74%, Petit Verdot 15%, Merlot 11%", "he")).toBe("קברנה סוביניון 74%, פטי ורדו 15%, מרלו 11%");
    expect(grapeNames("טמפרניו (טינטה דל פאיס)", "en")).toBe("Tempranillo");
    expect(grapeNames("Tempranillo (Tinta del País)", "he")).toBe("טמפרניו");
    expect(grapeNames("Tempranillo (Tinta del País)", "en")).toBe("Tempranillo (Tinta del País)");
    expect(grapeNames("קברנה סוביניון ושיראז (בלנד)", "en")).toBe("Cabernet Sauvignon and Syrah (Blend)");
    expect(grapeNames("Grenache, Syrah, Mourvèdre, Cinsault", "he")).toBe("גרנאש, סירה, מורבדר, סינסו");
    expect(grapeNames("Garnacha, Cariñena, Syrah", "he")).toBe("גרנאש, קריניאן, סירה");
  });
  it("leaves an unknown part as typed", () => {
    expect(grapeNames("בלנד טוסקני", "en")).toBe("בלנד טוסקני");
    expect(grapeNames("Xyz, Merlot", "he")).toBe("Xyz, מרלו");
  });
});

describe("the grape list", () => {
  it("gives each spelling to one grape only", () => {
    const owner = new Map<string, string>();
    const clashes: string[] = [];
    for (const [en, ...names] of GRAPES)
      for (const n of [en, ...names]) {
        const k = nameKey(n);
        if (owner.has(k) && owner.get(k) !== en) clashes.push(`${n}: ${owner.get(k)} / ${en}`);
        owner.set(k, en);
      }
    expect(clashes).toEqual([]);
  });
  it("knows every grape in the real cellar", () => {
    const real = ["טמפרניו", "סנג'ובזה", "פינו נואר", "קריניאן", "נביולו", "קברנה פרנק", "סירה", "גאמה", "ברברה", "ספרבי", "פרנץ' קולומבר", "מורבדר", "מלבק", "גרנאש רוב", "גרסיאנו", "פטי ורדו", "מרסלאן", "אליאניקו", "פריולנו", "פינו גריג'ו", "פינו ביאנקו", "Mazuelo", "Cinsault", "Gamay", "Chardonnay", "Garnacha"];
    const hebrew = /[\u0590-\u05ff]/;
    expect(real.filter((g) => grapeNames(g, hebrew.test(g) ? "en" : "he") === g)).toEqual([]);
  });
});
