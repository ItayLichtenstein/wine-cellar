import type { Database } from "@/lib/database.types";
import { EMPTY_EXTRA, type WineExtra } from "@/lib/wine-extra";
import { thumbLink } from "@/lib/thumb-link";
import type { BottleDetails, WineType } from "./details";
import type { BottleSize } from "@/lib/bottle-size";

/** What bottle_card (migration 57) returns: the bottle, its vintage and wine, and the household around it. */
export type BottleCardJson = {
  bottle: { id: string; status: BottleDetails["status"]; zone_id: string | null; slot: number | null; note: string | null; link_url: string | null; size?: BottleSize | null;
    price: { paid: number | null; regular: number | null; is_gift: boolean } | null };
  vintage: { id: string; year: number | null; drink_from: number | null; drink_to: number | null; peak_from: number | null; peak_to: number | null;
    alcohol: number | null; window_source: Database["public"]["Enums"]["window_source"] | null; wine_id: string; critics: { critic: string; score: number }[] };
  wine: { winery: string; name: string; type: WineType; grape: string | null; country: string | null; region: string | null;
    kosher: WineExtra["kosher"] | null; shape: WineExtra["shape"] | null; body: WineExtra["body"] | null; cellar_id: string;
    label_image_path: string | null; updated_at: string };
  ratings: { score: number; vintage_id: string | null; rater_id: string | null; name: string | null }[];
  years: (number | null)[];
  members: { id: string; name: string | null }[];
  can_edit: boolean;
  is_friend: boolean;
};

/** Turns bottle_card's answer into what the card shows. */
export function toBottleDetails(c: BottleCardJson, labelUrl: string | null): BottleDetails {
  const { bottle: b, vintage: v, wine: w } = c;
  const shared = c.ratings.filter((r) => r.rater_id === null);
  return {
    id: b.id,
    status: b.status,
    zoneId: b.zone_id,
    slot: b.slot,
    wineId: v.wine_id,
    vintageId: v.id,
    winery: w.winery,
    name: w.name,
    type: w.type,
    year: v.year,
    drinkFrom: v.drink_from,
    drinkTo: v.drink_to,
    peakFrom: v.peak_from,
    peakTo: v.peak_to,
    paid: b.price?.paid ?? null,
    regular: b.price?.regular ?? null,
    isGift: b.price?.is_gift ?? false,
    note: b.note ?? "",
    size: b.size ?? "",
    vintageRating: shared.find((r) => r.vintage_id === v.id)?.score ?? null,
    wineRating: shared.find((r) => r.vintage_id === null)?.score ?? null,
    extra: {
      ...EMPTY_EXTRA,
      grape: w.grape ?? "",
      country: w.country ?? "",
      region: w.region ?? "",
      kosher: w.kosher ?? "unknown",
      shape: w.shape ?? "standard",
      body: w.body ?? "",
      alcohol: v.alcohol !== null ? String(v.alcohol) : "",
      peakFrom: v.peak_from ? String(v.peak_from) : "",
      peakTo: v.peak_to ? String(v.peak_to) : "",
      windowSource: v.window_source ?? "",
      critics: v.critics,
      link: b.link_url ?? "",
    },
    wineYears: c.years,
    cellarId: w.cellar_id,
    labelPath: w.label_image_path,
    labelUrl,
    // The same link as in the fridge, so it usually comes from the phone's cache (row 94).
    labelThumb: thumbLink({ id: v.wine_id, label_image_path: w.label_image_path, updated_at: w.updated_at }),
    personalRatings: c.ratings
      .filter((r) => r.rater_id !== null)
      .map((r) => ({ raterId: r.rater_id!, name: r.name ?? "", score: r.score, vintageId: r.vintage_id })),
    members: c.members.map((m) => ({ id: m.id, name: m.name ?? "" })),
    canEdit: c.can_edit === true,
    isFriend: c.is_friend === true,
  };
}
