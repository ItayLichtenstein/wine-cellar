import { describe, expect, it, vi } from "vitest";
import { draftDetails, israelToday } from "./ai-apply";
import type { BottleDraft } from "./drafts";

const d: BottleDraft = {
  winery: "W", name: "N", type: "red", year: 2020, quantity: 1, price: null, grape: "Syrah", body: "full",
  country: "Israel", region: "", drinkFrom: null, drinkTo: null, note: "a gift", places: [], image: "",
  kosher: "yes", alcohol: 14, peakFrom: 2026,
};

describe("draftDetails", () => {
  it("sends the wine's details only for a wine new to the cellar, and the rest always", () => {
    expect(draftDetails(d, true)).toEqual({ grape: "Syrah", country: "Israel", body: "full", kosher: "yes", peak_from: 2026, alcohol: 14, note: "a gift" });
    expect(draftDetails(d, false)).toEqual({ peak_from: 2026, alcohol: 14, note: "a gift" });
  });

  it("sends the link with the note when the AI gave one", () => {
    expect(draftDetails({ ...d, link: "https://shop.example.com/x" }, false)).toEqual({ peak_from: 2026, alcohol: 14, note: "a gift", link_url: "https://shop.example.com/x" });
  });
});

describe("israelToday", () => {
  it("after midnight in Israel it is already the next day, though UTC is not", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T23:30:00Z")); // 01:30 in Israel
    expect(israelToday()).toBe("2026-12-03");
    vi.useRealTimers();
  });
});
