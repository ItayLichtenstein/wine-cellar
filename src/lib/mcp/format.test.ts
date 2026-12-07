import { describe, expect, it } from "vitest";
import type { ListBottle, ListRow } from "../bottle-list";
import { describeChange, formatHistory, formatRows, formatWineDetails, formatWineFacts, reportGaps, optionalLeft, toWineFacts, savedDifferently, noteNotSaved } from "./format";

const bottle = (over: Partial<ListBottle> = {}): ListBottle => ({
  id: "b", status: "stored", vintageId: "v", winery: "Yatir", name: "Forest", type: "red", year: 2019,
  country: "ישראל", kosher: "yes", shape: "standard", body: null, state: "now", drinkBy: 2027, price: 180, where: "מדף 3",
  ...over,
});
const row = (n: number, over: Partial<ListBottle> = {}): ListRow => {
  const bottles = Array.from({ length: n }, () => bottle(over));
  return { key: "k", bottles, first: bottles[0] };
};

describe("formatRows", () => {
  it("one short line per vintage, with count, readiness, place and price", () => {
    expect(formatRows([row(2)])).toBe("- Yatir – Forest 2019 ×2 · red · at its peak · drink by 2027 · מדף 3 · ₪180");
  });
  it("skips what is unknown and writes NV", () => {
    expect(formatRows([row(1, { year: null, drinkBy: null, price: null, state: "none" })])).toBe(
      "- Yatir – Forest NV · red · no drinking window recorded · מדף 3",
    );
  });
  it("shows a note shared by the whole vintage once", () => {
    expect(formatRows([row(2, { note: "מתנה מדן" })])).toContain(' · note: "מתנה מדן"');
  });
  it("a note on only some bottles says where that bottle is", () => {
    const bottles = [bottle({ id: "1", note: "מחיר רגיל באתר" }), bottle({ id: "2" })];
    const out = formatRows([{ key: "k", bottles, first: bottles[0] }], 40, new Map([["1", "shelf 2 slot 4"], ["2", "shelf 2 slot 5"]]));
    expect(out).toContain('note (shelf 2 slot 4): "מחיר רגיל באתר"');
    expect(out.match(/note/g)).toHaveLength(1);
  });
  it("caps long answers and says how many were left out", () => {
    const out = formatRows(Array.from({ length: 5 }, () => row(1)), 2);
    expect(out.split("\n")).toHaveLength(3);
    expect(out).toContain("3 more");
  });
  it("with exact places, lists where every bottle is", () => {
    const bottles = [bottle({ id: "1" }), bottle({ id: "2" }), bottle({ id: "3" }), bottle({ id: "4", status: "unplaced" })];
    const places = new Map([["1", "shelf 1 slot 2"], ["2", "shelf 3 slot 1"], ["3", "shelf 3 slot 1"]]);
    expect(formatRows([{ key: "k", bottles, first: bottles[0] }], 40, places)).toContain("shelf 1 slot 2; shelf 3 slot 1 (×2); outside the fridge");
  });
  it("says so when nothing matches", () => {
    expect(formatRows([])).toBe("No bottles match.");
  });
});

describe("formatHistory", () => {
  it("date, wine, place and notes", () => {
    const h = [{ id: "t", tastedOn: "2026-01-02", wineId: "w", title: "Yatir – Forest", year: 2019, place: "מסעדה", notes: "great", score: 4.5, fromCellar: true, vintageId: null }];
    expect(formatHistory(h, 10)).toBe("- 2026-01-02: Yatir – Forest 2019 (מסעדה) · rated 4.5/5 – great");
  });
});

describe("formatWineDetails", () => {
  const h = [{ id: "t", tastedOn: "2026-01-02", wineId: "w", title: "Yatir – Forest", year: 2018, place: "", notes: "great", score: 4.5, fromCellar: true, vintageId: null }];
  it("the cellar's vintages and the history of the same wine", () => {
    const out = formatWineDetails([row(2)], h, "forest");
    expect(out).toContain("In the cellar:");
    expect(out).toContain("Drunk before:");
    expect(out).toContain("great");
  });
  it("says so when nothing matches", () => {
    expect(formatWineDetails([], h, "barolo")).toContain("Nothing in the cellar");
  });
});

describe("body", () => {
  it("shows the body in the rows the AI reads", () => {
    expect(formatRows([row(1, { body: "medium_full" })])).toContain("medium-full body");
  });
});

describe("reportGaps", () => {
  const full = { winery: "Galil", name: "Alon", price: 65, grape: "Cabernet", body: "full", country: "Israel", region: "", drinkFrom: 2024, drinkTo: 2028, image: "c/web-1.webp", kosher: "yes", alcohol: 14 };

  it("says nothing is empty for a complete bottle", () => {
    const out = reportGaps([full]);
    expect(out.some((l) => l.includes("still empty"))).toBe(false);
    expect(out.join(" ")).toContain("Everything that can be looked up is filled in");
  });

  it("lists each empty detail and a missing photo", () => {
    const out = reportGaps([{ ...full, price: null, drinkFrom: null, drinkTo: null, image: "", country: "", grape: "", body: null, kosher: undefined, alcohol: undefined }]);
    expect(out[0]).toBe("Galil – Alon: still empty – drinking window, price, grape, body, country/region, kosher, alcohol %, label photo.");
    expect(out.join(" ")).toContain("estimates");
  });

  it("when it can still edit, the AI tries once more before handing a gap to the user", () => {
    const gap = { ...full, price: null, image: "" };
    expect(reportGaps([gap], true).join(" ")).toContain("set_label_photo");
    expect(reportGaps([gap]).join(" ")).not.toContain("set_label_photo");
    expect(reportGaps([full], true).join(" ")).not.toContain("set_label_photo");
  });

  it("always asks the user only what they alone know: price paid and a personal note", () => {
    for (const canFix of [true, false]) {
      const out = reportGaps([full], canFix).join(" ");
      expect(out).toContain("what they actually paid");
      expect(out).toContain("personal note");
    }
  });

  it("a missing photo makes the AI offer web photos; gaps are never left for later", () => {
    const gap = { ...full, image: "" };
    expect(reportGaps([gap], true).join(" ")).toContain("find the label photos on the web");
    expect(reportGaps([gap], true).join(" ")).toContain("never say you will do it later");
    expect(reportGaps([full], true).join(" ")).not.toContain("find the label photos on the web");
    expect(reportGaps([full], true).join(" ")).not.toContain("never say you will do it later");
  });

  it("counts a window with only one end as filled", () => {
    expect(reportGaps([{ ...full, drinkFrom: null }])[0]).not.toContain("drinking window");
  });
});

describe("optionalLeft", () => {
  it("names what is still empty, and says nothing when all is filled", () => {
    expect(optionalLeft("Kitchen", ["model"])).toContain("Kitchen: optional and still empty – model.");
    expect(optionalLeft("Kitchen", [])).toBe("");
  });
});

describe("formatWineFacts", () => {
  const wine = {
    winery: "Yatir", name: "Forest", grape: "Cabernet", country: "Israel", region: "Judean Hills", kosher: "yes" as const, shape: "standard" as const,
    wine_vintages: [
      { year: 2019, drink_from: 2021, drink_to: 2027, peak_from: 2023, peak_to: 2025, alcohol: 14, bottles: [{ status: "stored", link_url: null, bottle_prices: { paid: 150, regular: 180, is_gift: false } }] },
      { year: 2018, drink_from: null, drink_to: null, peak_from: null, peak_to: null, alcohol: null, bottles: [{ status: "consumed", bottle_prices: null }] },
    ],
  };
  it("shows every detail edit_wine can change, the price paid apart from the shelf price", () => {
    const out = formatWineFacts(toWineFacts([wine]));
    expect(out).toContain("Yatir – Forest: grape Cabernet · Israel, Judean Hills · kosher · standard bottle");
    expect(out).toContain("2019: window 2021–2027 · peak 2023–2025 · 14% · paid ₪150 · shelf price ₪180");
    expect(out).not.toContain("empty");
  });
  it("shows a bottle's link once, and only of bottles still in the cellar", () => {
    const linked = { ...wine, wine_vintages: [{ ...wine.wine_vintages[0], bottles: [
      { status: "stored", link_url: "https://shop.example.com/forest", bottle_prices: null },
      { status: "stored", link_url: "https://shop.example.com/forest", bottle_prices: null },
      { status: "consumed", link_url: "https://old.example.com", bottle_prices: null },
    ] }] };
    const out = formatWineFacts(toWineFacts([linked]));
    expect(out.match(/link https:\/\/shop\.example\.com\/forest/g)).toHaveLength(1);
    expect(out).not.toContain("old.example.com");
  });
  it("leaves out vintages that were all drunk", () => {
    expect(formatWineFacts(toWineFacts([wine]))).not.toContain("2018");
  });
  it("names what is still empty, so the AI fills only that", () => {
    const bare = { ...wine, grape: null, country: null, region: null, kosher: "unknown" as const,
      wine_vintages: [{ ...wine.wine_vintages[1], year: 2020, bottles: [{ status: "stored", bottle_prices: [] }] }] };
    const out = formatWineFacts(toWineFacts([bare]));
    expect(out).toContain("(empty: grape, country/region, kosher)");
    expect(out).toContain("2020: nothing recorded (empty: drinking window, alcohol %, price paid)");
  });
  it("a gift has no price to ask for", () => {
    const gift = { ...wine, wine_vintages: [{ ...wine.wine_vintages[0], bottles: [{ status: "stored", bottle_prices: { paid: null, regular: null, is_gift: true } }] }] };
    expect(formatWineFacts(toWineFacts([gift]))).not.toContain("price paid");
  });
});

describe("describeChange", () => {
  it("names the wine, what was done and when", () => {
    expect(describeChange("drink", { winery: "Antinori", name: "Tignanello", year: 2019 }, "2026-12-02T18:00:00Z")).toBe("Antinori – Tignanello 2019: marked as drunk (2026-12-02)");
  });
  it("a fridge by its name, created or changed", () => {
    expect(describeChange("fridge", { fridge: "Kitchen", created: true }, null)).toBe("Kitchen: fridge created");
    expect(describeChange("fridge", { fridge: "Kitchen" }, null)).toBe("Kitchen: fridge changed");
  });
  it("NV when the year is null, nothing when it is missing", () => {
    expect(describeChange("move", { winery: "Krug", name: "Grande Cuvée", year: null }, null)).toBe("Krug – Grande Cuvée NV: moved");
    expect(describeChange("label", { winery: "Krug", name: "Grande Cuvée" }, null)).toBe("Krug – Grande Cuvée: label photo set");
  });
});

describe("sizeCounts", () => {
  it("names only the sizes that were set", async () => {
    const { sizeCounts } = await import("./format");
    expect(sizeCounts([null, "magnum", null])).toEqual(["1 magnum"]);
    expect(sizeCounts(["half", "half", "double_magnum"])).toEqual(["2 half bottle", "1 double magnum"]);
    expect(sizeCounts([null, null])).toEqual([]);
  });
});


describe("telling the AI what was saved differently", () => {
  it("a cleaned region says what was saved and why", () => {
    expect(savedDifferently("יקב תל – קברנה פרנק", "region", "למרגלות תל שיפון, צפון הגולן", "צפון הגולן")).toContain('region saved as "צפון הגולן"');
    expect(savedDifferently("x", "region", "רמת הגולן", "רמת הגולן")).toBe("");
  });
  it("a note about sources is reported as not saved", () => {
    expect(noteNotSaved("x", "מחיר שוק לפי אתר היקב", "")).toContain("note NOT saved");
    expect(noteNotSaved("x", "מתנה מדן", "מתנה מדן")).toBe("");
    expect(noteNotSaved("x", "", "")).toBe("");
  });
});
