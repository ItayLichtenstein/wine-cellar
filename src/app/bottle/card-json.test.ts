import { describe, expect, it } from "vitest";
import { toBottleDetails, type BottleCardJson } from "./card-json";

const card: BottleCardJson = {
  bottle: { id: "b1", status: "stored", zone_id: "z1", slot: 2, note: null, link_url: null, price: { paid: 90, regular: 110, is_gift: false } },
  vintage: { id: "v1", year: 2019, drink_from: 2022, drink_to: 2030, peak_from: null, peak_to: null, alcohol: 14, window_source: null, wine_id: "w1",
    critics: [{ critic: "Suckling", score: 93 }] },
  wine: { winery: "Yatir", name: "Forest", type: "red", grape: null, country: "Israel", region: null, kosher: null, shape: null, body: null,
    cellar_id: "c1", label_image_path: "c1/w1.jpg", updated_at: "2026-12-03T10:00:00+00:00" },
  ratings: [
    { score: 4.5, vintage_id: "v1", rater_id: null, name: null },
    { score: 4, vintage_id: null, rater_id: null, name: null },
    { score: 3.5, vintage_id: "v1", rater_id: "u2", name: "Noa" },
  ],
  years: [2019, 2018],
  members: [{ id: "u2", name: null }],
  can_edit: true,
  is_friend: false,
};

describe("toBottleDetails", () => {
  it("flattens the card and splits shared and personal ratings", () => {
    const d = toBottleDetails(card, "https://signed");
    expect(d).toMatchObject({ winery: "Yatir", year: 2019, paid: 90, regular: 110, isGift: false, note: "", vintageRating: 4.5, wineRating: 4,
      wineYears: [2019, 2018], cellarId: "c1", labelUrl: "https://signed", canEdit: true, isFriend: false });
    expect(d.personalRatings).toEqual([{ raterId: "u2", name: "Noa", score: 3.5, vintageId: "v1" }]);
    expect(d.members).toEqual([{ id: "u2", name: "" }]);
    expect(d.extra).toMatchObject({ country: "Israel", kosher: "unknown", shape: "standard", alcohol: "14", critics: [{ critic: "Suckling", score: 93 }] });
    expect(d.labelThumb).toBe(`/api/thumb/w1?v=${Date.parse("2026-12-03T10:00:00+00:00")}`);
  });

  it("a friend without prices: no price, read-only", () => {
    const d = toBottleDetails({ ...card, bottle: { ...card.bottle, price: null }, can_edit: false, is_friend: true }, null);
    expect(d).toMatchObject({ paid: null, regular: null, isGift: false, canEdit: false, isFriend: true, labelUrl: null });
  });
});
