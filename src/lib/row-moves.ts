// Several bottles moved in one call, where one goes to a place another one
// leaves: two rows swapped, a row shifted by one. One at a time that takes a
// free slot and three moves a pair (16 moves for a shelf, 15 Dec 2026); here
// all are lifted first and put down together, with update_fridge()'s places.

import { pickFridge, findBottle } from "./draft-places";
import type { DraftPlace } from "./drafts";
import type { EditPlace } from "./shelf-levels";

type Bottle = { slot: number | null; id?: string; title?: string; year?: number | null };
type Zone = { id: string; kind: "row" | "stack"; capacity: number; label: string; bottles: Bottle[] };
type Fridge = { name: string; shelves: { zones: Zone[] }[] };
export type MoveRef = { winery: string; name: string; year: number | null; at: DraftPlace | null; outside?: true; to: DraftPlace };

/**
 * All the moves as one step, or null when that is not needed or not possible
 * (then they run one by one, in list order): every bottle and place in one
 * fridge, each bottle once, every place free once the bottles are lifted.
 * `loose`: the bottles outside the fridge, so a move that means one of them
 * never takes the same wine from inside.
 */
export function planTogether<F extends Fridge>(fridges: F[], loose: Parameters<typeof findBottle>[1], moves: MoveRef[]): { fridge: F; places: EditPlace[] } | null {
  const fridge = pickFridge(fridges, moves[0]?.to.fridge);
  if (!fridge || moves.length < 2) return null;
  const places: EditPlace[] = [];
  const lifted = new Set<string>();
  // The fridge without the bottles found so far: two bottles of one wine are two different ones.
  const rest = () => fridges.map((f) => ({ ...f, shelves: f.shelves.map((s) => ({ zones: s.zones.map((z) => ({ ...z, bottles: z.bottles.filter((b) => !b.id || !lifted.has(b.id)) })) })) }));
  // Bottles named with their place first: one named without it must not take them.
  for (const m of [...moves].sort((a, b) => Number(!a.at) - Number(!b.at))) {
    if (pickFridge(fridges, m.to.fridge) !== fridge) return null;
    const found = findBottle(rest(), loose, { ...m, kind: "move" });
    if (!found || !fridge.shelves.some((s) => s.zones.some((z) => z.bottles.some((b) => b.id === found.id)))) return null;
    lifted.add(found.id);
    places.push({ bottle: found.id, shelf: m.to.shelf, zone: m.to.zone, slot: m.to.slot });
  }
  let swaps = false;
  const taken = new Set<string>();
  const piled = new Map<string, number>();
  for (const p of places) {
    const zone = fridge.shelves[p.shelf - 1]?.zones[p.zone - 1];
    if (!zone) return null;
    const staying = zone.bottles.filter((b) => !b.id || !lifted.has(b.id));
    if (zone.kind === "stack") {
      p.slot = null;
      const n = (piled.get(zone.id) ?? staying.length) + 1;
      if (n > zone.capacity) return null;
      piled.set(zone.id, n);
      if (zone.bottles.length + (n - staying.length) > zone.capacity) swaps = true;
      continue;
    }
    if (!p.slot || p.slot > zone.capacity || taken.has(`${zone.id}:${p.slot}`) || staying.some((b) => b.slot === p.slot)) return null;
    taken.add(`${zone.id}:${p.slot}`);
    if (zone.bottles.some((b) => b.slot === p.slot)) swaps = true;
  }
  return swaps ? { fridge, places } : null;
}
