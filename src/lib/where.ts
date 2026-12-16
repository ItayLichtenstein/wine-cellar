import { dictionaries } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import type { FridgeView } from "./fridges";
import { zoneLabel } from "./zone-label";

/** Where a bottle is, in words: "מדף 3", "מחוץ למקרר". Shared by the app's list and the guest page. */
export function whereLabel(status: "stored" | "unplaced" | "in_transit", shelf: number | null | undefined, locale: Locale): string {
  const w = dictionaries[locale].where;
  if (status === "stored") return shelf ? w.shelf(shelf) : w.inFridge;
  return w[status];
}

export type BottlePlace = { fridge?: string; shelf: number; zone: string; slot: number | null };

/**
 * The exact place, for the bottle's card: "מדף 3, קדמי, מקום 2 מימין". The
 * fridge is drawn from right to left in both languages, so places count from
 * the right. The zone's name is left out when the shelf is one plain row.
 */
export function placeLine(p: BottlePlace, locale: Locale): string {
  const w = dictionaries[locale].where;
  return [p.fridge, w.shelf(p.shelf), p.zone && p.zone !== "שורה" ? zoneLabel(p.zone, locale) : "", p.slot ? w.slot(p.slot) : ""].filter(Boolean).join(", ");
}

/** The same, for a bottle drawn in one of these fridges (null = it is not in a fridge). */
export function placeInFridges(fridges: FridgeView[], bottleId: string, locale: Locale): string | null {
  for (const f of fridges)
    for (const [i, s] of f.shelves.entries())
      for (const z of s.zones) {
        const b = z.bottles.find((x) => x.id === bottleId);
        if (b) return placeLine({ fridge: fridges.length > 1 ? f.name : undefined, shelf: i + 1, zone: z.label, slot: b.slot }, locale);
      }
  return null;
}
