// A shelf has one part, or two (back and front). A part is a row, or a pile
// of 2–3 levels of bottles lying on each other. Each level is a zone, listed
// from the top one down, and its label says which level it is. No new tables:
// this file only reads and writes the zones a shelf already has.

import { FRONT_LABEL, LIMITS, clamp, frontZone, withoutFront, type Zone, type ZoneKind } from "./fridge-layout";

export const MAX_LEVELS = 3;
/** A row longer than this that becomes a pile is split between its levels, not doubled. */
const LONG_ROW = 8;

/**
 * A zone in the fridge form. `from`: removed zones whose bottles belong here
 * now (a level taken off, a back row merged into the front one).
 */
export type LevelZone = Zone & { id?: string; from?: string[] };

const isBottom = (label: string) => label.endsWith("תחתונה");

/**
 * The shelf's zones, grouped into parts (indexes, top level first). A pile
 * ends at its bottom level; piles without such labels (an old shelf type) go
 * in pairs, as they were always drawn.
 */
export function shelfParts(zones: { kind: string; label?: string }[]): number[][] {
  const parts: number[][] = [];
  let i = 0;
  while (i < zones.length) {
    if (zones[i].kind !== "stack") {
      parts.push([i++]);
      continue;
    }
    let end = i;
    while (zones[end]?.kind === "stack" && !isBottom(zones[end].label ?? "")) end++;
    if (zones[end]?.kind !== "stack") end = zones[i + 1]?.kind === "stack" ? i + 1 : i;
    parts.push(Array.from({ length: end - i + 1 }, (_, k) => i + k));
    i = end + 1;
  }
  return parts;
}

/** Whether the form can show this shelf as parts with levels (old shelf types keep plain counters). */
export function hasLevels(zones: Zone[]): boolean {
  const rest = withoutFront(zones);
  const parts = shelfParts(rest);
  return parts.length <= 2 && parts.every((p) => p.length <= MAX_LEVELS && (rest[p[0]].kind === "row" || isBottom(rest[p.at(-1)!].label)));
}

/** Names every zone by its place: back or front, and its level. */
function build(parts: LevelZone[][], front: LevelZone | undefined): LevelZone[] {
  const two = parts.length === 2;
  const named = parts.flatMap((part, p) =>
    part.map((zone, i) => {
      if (part.length === 1) {
        // A single row keeps its own name ("בקבוקים עומדים"), unless it was a level or one of two.
        const own = zone.kind === "row" && !["אחורי", "קדמי"].includes(zone.label) ? zone.label : "שורה";
        return { ...zone, kind: "row" as const, label: two ? (p === 0 ? "אחורי" : "קדמי") : own };
      }
      const level = i === part.length - 1 ? "תחתונה" : i === 0 ? "עליונה" : "אמצעית";
      return { ...zone, kind: "stack" as const, label: `${two ? (p === 0 ? "אחורית" : "קדמית") : "שכבה"} ${level}` };
    }),
  );
  return front ? [...named, front] : named;
}

const split = (zones: LevelZone[]) => shelfParts(withoutFront(zones)).map((p) => p.map((i) => zones[i]));
/** What a zone leaves behind when it goes: its own bottles, and those it had taken in. */
const origins = (z: LevelZone) => [...(z.id ? [z.id] : []), ...(z.from ?? [])];
const take = (zone: LevelZone, gone: LevelZone[]): LevelZone => {
  const from = [...(zone.from ?? []), ...gone.flatMap(origins)];
  return from.length ? { ...zone, from } : zone;
};

/** The most levels this part can have: 3, and at most 6 zones on the shelf. */
export function maxLevels(zones: LevelZone[], part: number): number {
  return Math.min(MAX_LEVELS, split(zones)[part].length + LIMITS.zonesPerShelf.max - zones.length);
}

/** Adds levels on top (each one bottle shorter than the one below), or takes the top ones off. */
export function setLevels(zones: LevelZone[], part: number, levels: number): LevelZone[] {
  const parts = split(zones);
  let levelsNow = parts[part];
  const target = clamp(levels, 1, maxLevels(zones, part));
  const only = levelsNow.length === 1 ? levelsNow[0] : null;
  if (only && target > 1 && only.capacity > LONG_ROW) levelsNow = [{ ...only, capacity: Math.ceil(only.capacity / target + (target - 1) / 2) }];
  while (levelsNow.length < target) {
    levelsNow = [{ kind: "stack", capacity: Math.max(1, levelsNow[0].capacity - 1), label: "" }, ...levelsNow];
  }
  if (levelsNow.length > target) {
    const gone = levelsNow.slice(0, levelsNow.length - target);
    levelsNow = levelsNow.slice(-target);
    levelsNow = [...levelsNow.slice(0, -1), take(levelsNow.at(-1)!, gone)];
  }
  return build(parts.map((p, i) => (i === part ? levelsNow : p)), frontZone(zones));
}

/** One part, or two: a new back row joins behind what is there; a back part that goes leaves its bottles to the front one. */
export function setParts(zones: LevelZone[], count: 1 | 2): LevelZone[] {
  const front = frontZone(zones);
  const parts = split(zones);
  if (parts.length === count) return zones;
  if (count === 1) return build([[...parts[1].slice(0, -1), take(parts[1].at(-1)!, parts[0])]], front);
  if (zones.length >= LIMITS.zonesPerShelf.max) return zones;
  // Back to two parts: bottles of a back part taken off a moment ago return to the back.
  const { from, ...bottom } = parts[0].at(-1)!;
  const back: LevelZone = { kind: "row", capacity: bottom.capacity, label: "", ...(from && { from }) };
  return build([[back], [...parts[0].slice(0, -1), bottom]], front);
}

/**
 * How far each level is pushed in, in half bottles, so that a bottle rests in
 * the groove between two bottles below it. Levels may hold any number, an
 * upper one even more than the one under it.
 */
export function levelOffsets(capacities: number[]): number[] {
  const offsets = [0];
  let side = 1;
  for (let i = capacities.length - 2; i >= 0; i--) {
    const diff = capacities[i + 1] - capacities[i];
    // An even difference, centred, would put bottle on bottle: move half a bottle aside, to each side in turn.
    const aside = diff % 2 === 0 ? side : 0;
    if (aside) side = -side;
    offsets.unshift(offsets[0] + diff + aside);
  }
  const least = Math.min(...offsets);
  return offsets.map((o) => o - least);
}

type OldZone = { id: string; kind: ZoneKind; bottles: { id: string; slot: number | null }[] };
/** Where a bottle goes after the edit: shelf, zone and slot, all counted from 1. */
export type EditPlace = { bottle: string; shelf: number; zone: number; slot: number | null };

/**
 * Where the bottles go when a shelf is rearranged: a bottle that lost its
 * place takes a free one in the same part, from the bottom level up, or else
 * anywhere on the same shelf. Those with no room leave the fridge (counted,
 * for the warning). A row that only got shorter lets its last bottles out.
 */
export function planBottles(before: OldZone[], after: LevelZone[][]): { places: EditPlace[]; leaving: number } {
  const old = new Map(before.map((z) => [z.id, z]));
  const places: EditPlace[] = [];
  let kept = 0;
  after.forEach((zones, s) => {
    const homeless: string[] = [];
    const room: Omit<EditPlace, "bottle">[] = [];
    for (const part of shelfParts(zones)) {
      const waiting: string[] = [];
      const seated: EditPlace[] = [];
      const free: Omit<EditPlace, "bottle">[] = [];
      for (const z of [...part].reverse()) {
        const zone = zones[z];
        const was = zone.id ? old.get(zone.id) : undefined;
        const bottles = [...(was?.bottles ?? [])].sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
        const at = (slot: number) => ({ shelf: s + 1, zone: z + 1, slot });
        const stays = (b: { slot: number | null }) => b.slot !== null && b.slot <= zone.capacity;
        const stay = bottles.filter(stays);
        seated.push(...stay.map((b) => ({ bottle: b.id, ...at(b.slot!) })));
        if (zone.kind === "stack" || was?.kind === "stack") waiting.push(...bottles.filter((b) => !stays(b)).map((b) => b.id));
        for (const id of zone.from ?? []) waiting.push(...(old.get(id)?.bottles ?? []).map((b) => b.id));
        const taken = new Set(stay.map((b) => b.slot));
        for (let n = 1; n <= zone.capacity; n++) if (!taken.has(n)) free.push(at(n));
      }
      const moved = waiting.slice(0, free.length).map((bottle, i) => ({ bottle, ...free[i] }));
      kept += seated.length + moved.length;
      // The ones that stay are sent too: which bottles a smaller level keeps is decided here, once.
      if (waiting.length) places.push(...seated, ...moved);
      homeless.push(...waiting.slice(free.length));
      room.push(...free.slice(moved.length));
    }
    const elsewhere = homeless.slice(0, room.length).map((bottle, i) => ({ bottle, ...room[i] }));
    kept += elsewhere.length;
    places.push(...elsewhere);
  });
  return { places, leaving: before.reduce((n, z) => n + z.bottles.length, 0) - kept };
}

/**
 * Another arrangement for the whole shelf: how many levels each part has, the
 * back one first ([1] a row, [2, 1] a pile with a row in front of it). What
 * stays keeps its id, so its bottles stay too.
 */
export function arrange(zones: LevelZone[], levels: readonly [number] | readonly [number, number]): LevelZone[] {
  const front = frontZone(zones);
  let next = zones;
  if (!hasLevels(zones)) {
    // An old kind of shelf: one row takes all its bottles, and is then arranged.
    const rest = withoutFront(zones);
    next = [{ kind: "row", capacity: Math.max(...rest.map((z) => z.capacity)), label: "", from: rest.flatMap(origins) }, ...(front ? [front] : [])];
  }
  next = setParts(next, levels.length);
  // Fewer levels first, so the shelf never passes 6 zones on the way.
  const now = split(next).map((p) => p.length);
  for (const p of levels.map((_, i) => i).sort((a, b) => levels[a] - now[a] - (levels[b] - now[b]))) next = setLevels(next, p, levels[p]);
  return next;
}

/** The arrangements the fridge form offers, as arrange() takes them. */
export const ARRANGEMENTS = {
  twoRows: [1, 1],
  oneRow: [1],
  doubleStack: [2],
  tripleStack: [3],
  twoStacks: [2, 2],
} as const satisfies Record<string, readonly number[]>;
export type Arrangement = keyof typeof ARRANGEMENTS;

/** Which arrangement a shelf has; one the form does not offer is "stacksAndRow" (piles, a row in front) or "other". */
export function arrangementOf(zones: LevelZone[]): Arrangement | "stacksAndRow" | "other" {
  const rest = withoutFront(zones);
  if (hasLevels(zones)) {
    const levels = shelfParts(rest).map((p) => p.length).join();
    const known = (Object.keys(ARRANGEMENTS) as Arrangement[]).find((k) => ARRANGEMENTS[k].join() === levels);
    if (known) return known;
  }
  const last = rest.at(-1);
  return last?.kind === "row" && rest.slice(0, -1).every((z) => z.kind === "stack") ? "stacksAndRow" : "other";
}

/** Adds the row of bottles lying across the front. */
export function addFront(zones: LevelZone[]): LevelZone[] {
  return [...zones, { kind: "row", capacity: 2, label: FRONT_LABEL }];
}
