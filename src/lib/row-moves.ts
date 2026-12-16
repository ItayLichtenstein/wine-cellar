// Several bottles moved in one call, where one goes to a place another one
// leaves: two rows swapped, a row shifted by one. One at a time that takes a
// free slot and three moves a pair (16 moves for a shelf, 15 Dec 2026); here
// all are lifted first and put down together, with move_bottles().

import { findBottle, firstFree, pickFridge } from "./draft-places";
import { isOutside, type DraftPlace } from "./drafts";

type Bottle = { slot: number | null; id?: string; title?: string; year?: number | null };
type Zone = { id: string; kind: "row" | "stack"; capacity: number; label: string; bottles: Bottle[] };
type Fridge = { name: string; shelves: { zones: Zone[] }[] };
export type MoveRef = { winery: string; name: string; year: number | null; at: DraftPlace | null; to: DraftPlace };
/** One bottle as move_bottles() takes it; no zone = outside the fridge. */
export type BottleMove = { bottle: string; zone: string | null; slot: number | null };

/**
 * All the moves as one step, in the list's order, with the places the
 * bottles leave (`back`: the same step undone). Null when that is not needed
 * or not possible, and then they run one by one: every bottle once, every
 * place free once the bottles are lifted.
 */
export function planTogether(fridges: Fridge[], loose: Parameters<typeof findBottle>[1], refs: MoveRef[]): { moves: BottleMove[]; back: BottleMove[] } | null {
  if (refs.length < 2) return null;
  const now = new Map<string, BottleMove>(loose.map((b) => [b.id, { bottle: b.id, zone: null, slot: null }]));
  const zones = fridges.flatMap((f) => f.shelves.flatMap((s) => s.zones));
  for (const z of zones) for (const b of z.bottles) if (b.id) now.set(b.id, { bottle: b.id, zone: z.id, slot: b.slot });

  const lifted = new Set<string>();
  // Without the bottles found so far: two bottles of one wine are two different ones.
  const rest = () => fridges.map((f) => ({ ...f, shelves: f.shelves.map((s) => ({ zones: s.zones.map((z) => ({ ...z, bottles: z.bottles.filter((b) => !b.id || !lifted.has(b.id)) })) })) }));
  const moves: BottleMove[] = [];
  // Bottles named with their place first: one named without it must not take them.
  for (const i of refs.map((_, n) => n).sort((a, b) => Number(!refs[a].at) - Number(!refs[b].at))) {
    const { to } = refs[i];
    const found = findBottle(rest(), loose.filter((b) => !lifted.has(b.id)), { ...refs[i], kind: "move" });
    const zone = isOutside(to) ? null : pickFridge(fridges, to.fridge)?.shelves[to.shelf - 1]?.zones[to.zone - 1];
    if (!found || zone === undefined) return null;
    lifted.add(found.id);
    moves[i] = { bottle: found.id, zone: zone?.id ?? null, slot: zone ? to.slot : null };
  }

  let swaps = false;
  for (const z of zones) {
    const coming = moves.filter((m) => m.zone === z.id);
    const staying = z.bottles.filter((b) => !b.id || !lifted.has(b.id));
    if (!coming.length) continue;
    if (z.kind === "stack") {
      // "On the pile", with no slot: the first one nobody stays in or asks for.
      for (const m of coming) m.slot ??= firstFree(z.capacity, (n) => [...staying, ...coming].some((b) => b.slot === n)) ?? null;
    }
    const slots = coming.map((m) => m.slot);
    if (slots.some((s) => !s || s > z.capacity || staying.some((b) => b.slot === s)) || new Set(slots).size < slots.length) return null;
    if (z.bottles.some((b) => slots.includes(b.slot))) swaps = true;
  }
  return swaps ? { moves, back: moves.map((m) => now.get(m.bottle)!) } : null;
}
