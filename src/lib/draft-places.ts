// Turning an AI's "shelf 3, zone 1, slot 2" into a real place in a fridge,
// and describing the fridges back to the AI in the same words. Pure, so
// both directions are tested; used by the MCP server and the approval screen.

import { dictionaries } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/locales";
import { isOutside, type DraftPlace } from "./drafts";
import { zoneLabel } from "./zone-label";

type Zone = { id: string; kind: "row" | "stack"; capacity: number; label: string; bottles: { slot: number | null; id?: string; title?: string; year?: number | null }[] };
type Fridge = { name: string; kind?: "fridge" | "cabinet"; shelves: { zones: Zone[] }[] };
export type ResolvedPlace = { zoneId: string; slot: number };

/** The first free place in a zone, or undefined when it is full. */
export const firstFree = (capacity: number, isTaken: (slot: number) => boolean): number | undefined =>
  Array.from({ length: capacity }, (_, k) => k + 1).find((n) => !isTaken(n));

/**
 * The fridge an AI named: by name (any case), or by number ("2", "Fridge 2",
 * as fridge_layout numbers them). No name = the first fridge. A name that
 * matches nothing is undefined, never a guess: with two fridges, a wrong
 * name must not put a bottle in the other one.
 */
export function pickFridge<F extends { name: string }>(fridges: F[], name: string | undefined | null): F | undefined {
  const n = (name ?? "").trim().toLowerCase();
  if (!n) return fridges[0];
  const byName = fridges.find((f) => f.name.trim().toLowerCase() === n);
  if (byName) return byName;
  const num = n.match(/^(?:fridge|מקרר)?\s*#?(\d+)$/);
  if (num) return fridges[Number(num[1]) - 1];
  return fridges.length === 1 ? fridges[0] : undefined; // one fridge: the name cannot be wrong
}

/** Every stored bottle's exact place, in the words fridge_layout uses (for the AI), with the zone's name ("קדמי"). */
export function bottlePlaces(fridges: Fridge[]): Map<string, string> {
  const out = new Map<string, string>();
  const multi = fridges.length > 1;
  for (const f of fridges) {
    for (const [si, shelf] of f.shelves.entries()) {
      for (const [zi, z] of shelf.zones.entries()) {
        for (const b of z.bottles) {
          if (!b.id) continue;
          out.set(b.id, [multi ? `fridge "${f.name}"` : "", `shelf ${si + 1}`, shelf.zones.length > 1 ? `zone ${zi + 1}${z.label ? ` "${z.label}"` : ""}` : "", b.slot ? `slot ${b.slot}` : ""].filter(Boolean).join(" "));
        }
      }
    }
  }
  return out;
}

/**
 * Resolves each place to a free spot. A place that does not exist, or is
 * taken (by a bottle already there, or by an earlier place in this batch),
 * is skipped: that bottle goes "out of the fridge" instead of failing.
 * `taken` is shared across a whole batch, so two drafts never get one slot.
 * A pile's level may come without a slot ("on the pile"): the first one left
 * free by the places that do name theirs.
 */
export function resolvePlaces(fridges: Fridge[], places: DraftPlace[], taken: Set<string> = new Set()): ResolvedPlace[] {
  const out: ResolvedPlace[] = [];
  const order = places.map((_, i) => i).sort((a, b) => Number(places[a].slot === null) - Number(places[b].slot === null));
  for (const i of order) {
    const p = places[i];
    const zone = pickFridge(fridges, p.fridge)?.shelves[p.shelf - 1]?.zones[p.zone - 1];
    if (!zone) continue;
    const isTaken = (n: number) => taken.has(`${zone.id}:${n}`) || zone.bottles.some((b) => b.slot === n);
    const slot = p.slot ?? (zone.kind === "stack" ? firstFree(zone.capacity, isTaken) : undefined);
    if (!slot || slot > zone.capacity || isTaken(slot)) continue;
    taken.add(`${zone.id}:${slot}`);
    out[i] = { zoneId: zone.id, slot };
  }
  return out.filter(Boolean);
}

/** Where a moved bottle goes: a free place, or outside the fridge (no zone). Null = the place does not exist or is taken. */
export type MoveTarget = { zoneId: string | null; slot: number | null };
export const resolveTarget = (fridges: Fridge[], to: DraftPlace): MoveTarget | null =>
  isOutside(to) ? { zoneId: null, slot: null } : (resolvePlaces(fridges, [to])[0] ?? null);

/** The fridges as the AI should read them: numbered like the screen, with free slots. */
export function describeFridges(fridges: Fridge[]): string {
  if (fridges.length === 0) return "No fridge yet. Offer to set one up with create_fridge (from a photo of it, its brand and model, or the user's description), or the user can do it on the site.";
  return fridges
    .map((f, i) => {
      const shelves = f.shelves.map((s, si) => {
        const zones = s.zones.map((z, zi) => {
          const free = Array.from({ length: z.capacity }, (_, k) => k + 1).filter((n) => !z.bottles.some((b) => b.slot === n));
          return `zone ${zi + 1} "${z.label}" (${z.kind === "stack" ? "a level of a pile" : "row"}, slots 1-${z.capacity}, slot 1 = rightmost as seen on the site): free ${free.length ? free.join(",") : "none"}`;
        });
        return `  shelf ${si + 1} (from the top): ${zones.join("; ")}`;
      });
      // A cabinet is stored like a fridge; the AI should call it what it is.
      const cabinet = f.kind === "cabinet" ? " (a cabinet or rack, not a fridge: call it that)" : "";
      return [`Fridge ${i + 1}: "${f.name}"${cabinet}`, ...shelves].join("\n");
    })
    .join("\n")
    .concat("\nShelf 0 = outside the fridge, in every tool that takes a place of a bottle in the cellar.")
    .concat(fridges.length > 1 ? `\n${fridges.length} fridges: always pass \`fridge\` (its name, or its number as above) in every place.` : "");
}

/** "מדף 1 (מקומות 1, 2) · מדף 2 (3 בקבוקים)": where a draft's bottles go, short. */
export function placesSummary(places: DraftPlace[], locale: Locale = "he"): string {
  const w = locale === "en" ? { shelf: "Shelf", place: "place", places: "places", bottles: "bottles" } : { shelf: "מדף", place: "מקום", places: "מקומות", bottles: "בקבוקים" };
  const byShelf = new Map<string, DraftPlace[]>();
  for (const p of places) {
    const key = `${p.fridge ? `${p.fridge}, ` : ""}${w.shelf} ${p.shelf}`;
    byShelf.set(key, [...(byShelf.get(key) ?? []), p]);
  }
  return [...byShelf]
    .map(([shelf, ps]) => {
      const slots = ps.map((p) => p.slot).filter((n): n is number => n !== null);
      if (slots.length === ps.length) return `${shelf} (${slots.length === 1 ? w.place : w.places} ${slots.join(", ")})`;
      return ps.length === 1 ? shelf : `${shelf} (${ps.length} ${w.bottles})`;
    })
    .join(" · ");
}

/** A bottle the AI named: where it is now (null = outside the fridge). */
export type FoundBottle = { id: string; where: string };

/**
 * Finds the bottle an action draft means: same wine (winery – name, any
 * case) and vintage; if the AI said where it is, the one there. Bottles in
 * the fridge first, then the ones outside it. A move without a place is the
 * other way round: it puts away the bottle waiting outside, and must not
 * shuffle the same wine already in the fridge (15 Dec 2026), unless it is the
 * move that takes a bottle out. Null = not found.
 */
export function findBottle(
  fridges: Fridge[],
  loose: { id: string; title: string; year: number | null; status?: "unplaced" | "in_transit" }[],
  ref: { kind?: string; winery: string; name: string; year: number | null; at: DraftPlace | null; to?: DraftPlace },
  locale: Locale = "he",
): FoundBottle | null {
  const title = `${ref.winery} – ${ref.name}`.toLowerCase();
  const same = (b: { title?: string; year?: number | null }) => b.title?.toLowerCase() === title && (b.year ?? null) === ref.year;
  const waiting = loose.find((b) => same(b) && b.status !== "in_transit");
  const outside = waiting ?? loose.find(same);
  const found = (b: { id: string }) => ({ id: b.id, where: dictionaries[locale].where.unplaced });
  if (isOutside(ref.at)) return outside ? found(outside) : null;
  if (!ref.at && ref.kind === "move" && waiting && !isOutside(ref.to)) return found(waiting);
  const multi = fridges.length > 1;
  for (const f of fridges) {
    for (const [si, shelf] of f.shelves.entries()) {
      for (const [zi, z] of shelf.zones.entries()) {
        for (const b of z.bottles) {
          if (!b.id || !same(b)) continue;
          if (ref.at) {
            const fridgeOk = !ref.at.fridge || pickFridge(fridges, ref.at.fridge) === f;
            if (!fridgeOk || ref.at.shelf !== si + 1 || ref.at.zone !== zi + 1 || (ref.at.slot !== null && b.slot !== ref.at.slot)) continue;
          }
          return { id: b.id, where: `${multi ? `${f.name}, ` : ""}${locale === "en" ? "Shelf" : "מדף"} ${si + 1}${b.slot ? `, ${locale === "en" ? "Place" : "מקום"} ${b.slot}` : ""}` };
        }
      }
    }
  }
  if (ref.at) return null; // it was supposed to be in the fridge, at that place
  return outside ? found(outside) : null;
}

/**
 * "מדף 1, קדמי, מקום 1": one place in words, with the zone's own name from
 * the fridge. A shelf's only zone goes unnamed ("מדף 1, מקום 3"), as in the
 * fridge drawing.
 */
export function placeText(fridges: Fridge[], p: DraftPlace, locale: Locale = "he"): string {
  if (isOutside(p)) return dictionaries[locale].where.unplaced;
  const fridge = pickFridge(fridges, p.fridge);
  const zones = fridge?.shelves[p.shelf - 1]?.zones ?? [];
  const zone = zones.length > 1 ? zones[p.zone - 1] : undefined;
  const en = locale === "en";
  return [
    fridges.length > 1 && fridge ? fridge.name : "",
    en ? `Shelf ${p.shelf}` : `מדף ${p.shelf}`,
    zone?.label ? zoneLabel(zone.label, locale) : "",
    p.slot ? (en ? `Place ${p.slot}` : `מקום ${p.slot}`) : "",
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * The vintage an AI meant when it gave none. Omitted (not null, which means
 * NV) and the cellar holds this wine in one vintage only: that vintage, so
 * "we drank the white" works without a round trip to search_cellar (weaker
 * models stop at "not found"). Several vintages or none: null, the old
 * meaning, and the tool says it was not found.
 */
export function guessYear(bottles: { winery: string; name: string; year: number | null }[], ref: { winery: string; name: string; year?: number | null }): number | null {
  if (ref.year !== undefined) return ref.year;
  const same = (s: string, t: string) => s.trim().toLowerCase() === t.trim().toLowerCase();
  const years = new Set(bottles.filter((b) => same(b.winery, ref.winery) && same(b.name, ref.name)).map((b) => b.year));
  return years.size === 1 ? [...years][0] : null;
}
