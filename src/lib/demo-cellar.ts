import type { Locale } from "@/i18n/locales";
import { SHELVES, WINES } from "./demo-wines";
import type { SharedCellarJson } from "./shared-cellar";

const PLACES = 5;

/**
 * The sample cellar ("Dana's") that anyone may open before signing in, in
 * the shape of a view link's answer. It lives in the code: no account, no
 * database call, and nobody's real data.
 */
export function demoCellar(year: number, locale: Locale, fridgeName: string): SharedCellarJson {
  return {
    names: [locale === "he" ? "דנה" : "Dana"],
    hide_prices: true,
    fridges: [
      {
        id: "demo",
        name: fridgeName,
        brand: null,
        kind: "fridge",
        model: null,
        shelves: Array.from({ length: SHELVES }, (_, i) => ({
          id: `shelf-${i + 1}`,
          zones: [{ id: `zone-${i + 1}`, kind: "row", capacity: PLACES, label: null }],
        })),
      },
    ],
    bottles: WINES.map((w) => ({
      id: w.photo,
      status: "stored",
      zone_id: `zone-${w.shelf}`,
      slot: w.slot,
      shelf: w.shelf,
      year: w.year,
      drink_from: w.from === null ? null : year + w.from,
      drink_to: w.to === null ? null : year + w.to,
      peak_from: null,
      peak_to: null,
      winery: w.winery,
      name: w.name,
      type: w.type,
      country: w.country,
      kosher: "unknown",
      shape: "standard",
      thumb: `/demo/${w.photo}.jpg`,
      grape: w.grape,
      region: w.region,
      alcohol: null,
      critics: [],
      price: null,
    })),
  };
}
