import { describe, expect, it } from "vitest";
import { buildPrompt, parseAiAnswer, parseBottleDraft } from "./drafts";
import { DRINK_WINDOW_SOURCES } from "./drink-window-sources";

describe("parseBottleDraft", () => {
  it("accepts a forgiving shape: other key names, numbers as text, Hebrew type, NV", () => {
    const r = parseBottleDraft({ producer: "Yatir", wine: "Forest", סוג: "אדום", vintage: "NV", count: "2", price: "₪180" }, 2026);
    expect(r).toMatchObject({ ok: true, draft: { winery: "Yatir", name: "Forest", type: "red", year: null, quantity: 2, price: 180 } });
  });

  it("saves the region as one area and drops a note about sources (ChatGPT, Dec 2026)", () => {
    const r = parseBottleDraft(
      { winery: "יקב תל", name: "קברנה פרנק", country: "ישראל", region: "למרגלות תל שיפון, צפון הגולן, ישראל", note: "מחיר שוק לפי אתר היקב, חלון שתייה משוער" },
      2026,
    );
    expect(r).toMatchObject({ ok: true, draft: { region: "צפון הגולן", note: "" } });
    expect(parseBottleDraft({ winery: "a", name: "b", note: "מתנה מדן" }, 2026)).toMatchObject({ ok: true, draft: { note: "מתנה מדן" } });
  });

  it("explains how to fix a missing name", () => {
    expect(parseBottleDraft({ winery: "Yatir" }, 2026)).toEqual({ ok: false, error: expect.stringContaining('"name"') });
  });

  it("rejects an unknown type, a future vintage and a backwards window", () => {
    expect(parseBottleDraft({ winery: "a", name: "b", type: "beer" }, 2026).ok).toBe(false);
    expect(parseBottleDraft({ winery: "a", name: "b", year: 2031 }, 2026).ok).toBe(false);
    expect(parseBottleDraft({ winery: "a", name: "b", drink_from: 2030, drink_to: 2025 }, 2026).ok).toBe(false);
  });

  it("keeps an http(s) link and drops anything else", () => {
    const r = parseBottleDraft({ winery: "a", name: "b", link_url: "https://shop.example.com/b" }, 2026);
    expect(r.ok && r.draft.link).toBe("https://shop.example.com/b");
    const bad = parseBottleDraft({ winery: "a", name: "b", link: "javascript:alert(1)" }, 2026);
    expect(bad.ok && "link" in bad.draft).toBe(false);
  });

  it("caps text length", () => {
    const r = parseBottleDraft({ winery: "a".repeat(500), name: "b" }, 2026);
    expect(r.ok && r.draft.winery.length).toBe(120);
  });
});

describe("parseAiAnswer", () => {
  it("finds the JSON inside prose and a code fence, and keeps the good items", () => {
    const answer = 'Here you go:\n```json\n[{"winery":"Yatir","name":"Forest","year":2019},{"winery":"x"}]\n```\nEnjoy!';
    const r = parseAiAnswer(answer, 2026);
    expect(r.drafts).toHaveLength(1);
    expect(r.errors).toEqual([expect.stringMatching(/^בקבוק 2 לא נקלט/)]);
  });

  it("accepts {bottles: [...]} and a single object", () => {
    expect(parseAiAnswer('{"bottles":[{"winery":"a","name":"b"}]}', 2026).drafts).toHaveLength(1);
    expect(parseAiAnswer('{"winery":"a","name":"b"}', 2026).drafts).toHaveLength(1);
  });

  it("says when there is no JSON", () => {
    expect(parseAiAnswer("I could not read the label", 2026).errors).toHaveLength(1);
  });
});

describe("buildPrompt", () => {
  it("tells the AI where to take the drinking window from, experts first and a guess last", () => {
    const p = buildPrompt("add", [], "");
    expect(p).toContain(DRINK_WINDOW_SOURCES);
    const at = (s: string) => DRINK_WINDOW_SOURCES.indexOf(s);
    expect(at("critics")).toBeLessThan(at("winery"));
    expect(at("winery")).toBeLessThan(at("wine shops"));
    expect(at("wine shops")).toBeLessThan(at("estimate"));
    expect(at("estimate")).toBeLessThan(at("no information"));
  });

  const cellar = [{ title: "Yatir – Forest", year: 2019, count: 2, state: "בשיא", where: "מדף 1" }];
  it("includes the cellar and the answer format", () => {
    const p = buildPrompt("add", cellar, "");
    expect(p).toContain("Yatir – Forest 2019 ×2");
    expect(p).toContain('"winery"');
  });
  it("the drink prompt carries the occasion", () => {
    expect(buildPrompt("drink", cellar, "ארוחה איטלקית")).toContain("ארוחה איטלקית");
  });
});

describe("buildPrompt with the fridge layout", () => {
  it("adds the layout and the places format only when given", () => {
    expect(buildPrompt("add", [], "", "Fridge 1: \"x\"")).toContain("add `places`");
    expect(buildPrompt("add", [], "")).not.toContain("add `places`");
  });
});

describe("bottles on their way", () => {
  it("keeps on_the_way and drops places, which they cannot have yet", () => {
    const r = parseBottleDraft({ winery: "Tzora", name: "Shoresh", quantity: 2, on_the_way: true, places: [{ shelf: 1, slot: 1 }] }, 2026);
    expect(r.ok && r.draft.onTheWay).toBe(true);
    expect(r.ok && r.draft.places).toEqual([]);
  });
  it("is left out otherwise", () => {
    const r = parseBottleDraft({ winery: "Tzora", name: "Shoresh" }, 2026);
    expect(r.ok && "onTheWay" in r.draft).toBe(false);
  });
});

describe("a wine's body", () => {
  it("reads it in any spelling the AI uses, and drops anything else", () => {
    const body = (v: unknown) => {
      const r = parseBottleDraft({ winery: "Tzora", name: "Shoresh", body: v }, 2026);
      return r.ok ? (r.draft.body ?? null) : "error";
    };
    expect(body("Medium-full")).toBe("medium_full");
    expect(body("full")).toBe("full");
    expect(body("heavy")).toBe(null);
  });
});

describe("more details in a bottle draft", () => {
  it("keeps kosher, alcohol, shape and peak when given, and drops what is unclear", () => {
    const r = parseBottleDraft({ winery: "W", name: "N", kosher: "yes", alcohol: "13.5%", shape: "burgundy", peak_from: 2027, peak_to: 2029 }, 2026);
    expect(r.ok && r.draft).toMatchObject({ kosher: "yes", alcohol: 13.5, shape: "burgundy", peakFrom: 2027, peakTo: 2029 });
    const bad = parseBottleDraft({ winery: "W", name: "N", kosher: "maybe", alcohol: 80, peak_from: 2030, peak_to: 2027 }, 2026);
    expect(bad.ok && [bad.draft.kosher, bad.draft.alcohol, bad.draft.peakFrom]).toEqual([undefined, undefined, undefined]);
  });
});
