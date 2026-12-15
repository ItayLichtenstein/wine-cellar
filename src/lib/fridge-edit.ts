// An AI's change to a fridge's layout ("one more slot in shelf 5"), turned
// into the shelves update_fridge() takes. Pure, so it is tested. Ids are
// kept, so every bottle stays where it is; a change that would push a
// bottle out of the fridge is refused here (the user does that on the site).

import { estimateShelves, type ModelSpec } from "./fridge-catalog";
import { SHELF_PRESETS, LIMITS, FRONT_LABEL, frontZone, withoutFront, type PresetKey } from "./fridge-layout";
import { MAX_LEVELS, hasLevels, planBottles, setLevels, setParts, shelfParts, type EditPlace, type LevelZone } from "./shelf-levels";

type Zone = { id: string; kind: "row" | "stack"; capacity: number; label: string; bottles: { id?: string; slot: number | null }[] };
type Fridge = { name: string; brand?: string | null; model?: string | null; shelves: { id: string; zones: Zone[] }[] };

/**
 * Another arrangement for a shelf: how many bottles lie on each level, from
 * the bottom one up. One level is a plain row, 2–3 are a pile. `back_levels`:
 * the bottles behind them, when the shelf is two rows deep.
 */
export type Reshape = { shelf: number; levels: number[]; back_levels?: number[] };

/** The shelf's zones in the new arrangement. Zones that stay keep their id, so their bottles stay too. */
export function reshapeShelf(zones: LevelZone[], { levels, back_levels }: Omit<Reshape, "shelf">): LevelZone[] {
  const front = frontZone(zones);
  let next = zones;
  if (!hasLevels(zones)) {
    // An old kind of shelf: one row takes all its bottles, and is then arranged.
    const rest = withoutFront(zones) as LevelZone[];
    next = [{ kind: "row", capacity: 1, label: "", from: rest.flatMap((z) => (z.id ? [z.id] : [])) }, ...(front ? [front] : [])];
  }
  const wanted = back_levels?.length ? [back_levels, levels] : [levels];
  // Fewer levels first, so the shelf never passes 6 zones on the way.
  next = setParts(next, wanted.length as 1 | 2);
  const order = wanted.map((_, p) => p).sort((a, b) => wanted[a].length - shelfParts(withoutFront(next))[a].length - (wanted[b].length - shelfParts(withoutFront(next))[b].length));
  for (const p of order) next = setLevels(next, p, wanted[p].length);
  const parts = shelfParts(withoutFront(next));
  const size = new Map(parts.flatMap((part, p) => part.map((z, i) => [z, wanted[p][part.length - 1 - i]] as const)));
  return next.map((z, i) => (size.has(i) ? { ...z, capacity: size.get(i)! } : z));
}

/** A shelf as an AI describes it: its arrangement (or its levels, as in Reshape), and maybe bottles lying across the front. */
export type ShelfInput = { arrangement?: PresetKey; size?: number; levels?: number[]; back_levels?: number[]; front?: number };

const fit = (n: number) => Math.min(LIMITS.capacity.max, Math.max(LIMITS.capacity.min, Math.round(n)));

/** The shelf as update_fridge() takes it; a front row is the shelf's last zone, as on the site. */
export function makeShelf(s: ShelfInput): FridgeShelfJson {
  const zones: LevelZone[] = s.levels?.length
    ? reshapeShelf([{ kind: "row", capacity: 1, label: "" }], { levels: s.levels.slice(0, MAX_LEVELS).map(fit), back_levels: s.back_levels?.slice(0, MAX_LEVELS).map(fit) })
    : [...(SHELF_PRESETS[s.arrangement ?? "oneRow"].make(fit(s.size ?? 6)) as FridgeShelfJson).zones];
  if (s.front && s.front > 0) zones.push({ kind: "row", capacity: fit(s.front), label: FRONT_LABEL });
  return { zones };
}

export type FridgeShelfJson = { id?: string; zones: LevelZone[] };

export type FridgeEdit = {
  /** New size of a zone: shelf from the top, zone 1 = back row / upper layer / only row. */
  resize?: { shelf: number; zone?: number; capacity: number }[];
  /** Shelves to arrange another way, keeping their bottles. */
  reshape?: Reshape[];
  /** New shelves at the bottom of the fridge. */
  add_shelves?: ShelfInput[];
  /** Bottles lying across the front of a shelf: adds, resizes or (0) removes that row. */
  front?: { shelf: number; bottles: number }[];
  /** Empty shelves to remove, by number from the top. */
  remove_shelves?: number[];
  name?: string;
  /** Fill in or correct the fridge's brand and model ("" clears). */
  brand?: string;
  model?: string;
};

/** The fridge as update_fridge() takes it (for an undo, too). */
export function fridgeJson(f: Fridge): FridgeShelfJson[] {
  return f.shelves.map((s) => ({ id: s.id, zones: s.zones.map(({ id, kind, capacity, label }) => ({ id, kind, capacity, label })) }));
}

export type FridgeEditResult =
  | { ok: true; shelves: FridgeShelfJson[]; name: string; brand: string | null; model: string | null; summary: string[]; places: EditPlace[] }
  | { ok: false; error: string };

/** Where the fridge's bottles are now, as update_fridge() takes it (for an undo). */
function currentPlaces(f: Fridge): EditPlace[] {
  return f.shelves.flatMap((s, si) => s.zones.flatMap((z, zi) => z.bottles.flatMap((b) => (b.id ? [{ bottle: b.id, shelf: si + 1, zone: zi + 1, slot: b.slot }] : []))));
}

/** Where the bottles of every shelf touched by `moved` were before it. */
export function placesBefore(f: Fridge, moved: EditPlace[]): EditPlace[] {
  const was = currentPlaces(f);
  const ids = new Set(moved.map((p) => p.bottle));
  const shelves = new Set(was.filter((p) => ids.has(p.bottle)).map((p) => p.shelf));
  return was.filter((p) => shelves.has(p.shelf));
}

export function applyFridgeEdit(f: Fridge, edit: FridgeEdit): FridgeEditResult {
  const shelves = fridgeJson(f);
  const summary: string[] = [];

  for (const r of edit.reshape ?? []) {
    const shelf = shelves[r.shelf - 1];
    if (!shelf) return { ok: false, error: `there is no shelf ${r.shelf}` };
    const all = [...r.levels, ...(r.back_levels ?? [])];
    if (!r.levels.length || Math.max(r.levels.length, r.back_levels?.length ?? 0) > MAX_LEVELS) return { ok: false, error: `shelf ${r.shelf}: 1 to ${MAX_LEVELS} levels` };
    if (all.some((n) => !Number.isInteger(n) || n < LIMITS.capacity.min || n > LIMITS.capacity.max)) return { ok: false, error: `a level holds ${LIMITS.capacity.min} to ${LIMITS.capacity.max} bottles` };
    if (all.length + (frontZone(shelf.zones) ? 1 : 0) > LIMITS.zonesPerShelf.max) return { ok: false, error: `shelf ${r.shelf}: at most ${LIMITS.zonesPerShelf.max} levels and rows together` };
    shelf.zones = reshapeShelf(shelf.zones, r);
    const say = (levels: number[]) => (levels.length > 1 ? `a pile of ${levels.join("+")} (bottom level first)` : `a row of ${levels[0]}`);
    summary.push(`shelf ${r.shelf}: ${r.back_levels?.length ? `${say(r.back_levels)} at the back, ${say(r.levels)} in front` : say(r.levels)}`);
  }

  for (const r of edit.resize ?? []) {
    const zone = shelves[r.shelf - 1]?.zones[(r.zone ?? 1) - 1];
    if (!zone) return { ok: false, error: `shelf ${r.shelf} has no zone ${r.zone ?? 1} (see fridge_layout)` };
    if (r.capacity < LIMITS.capacity.min || r.capacity > LIMITS.capacity.max) {
      return { ok: false, error: `a zone holds ${LIMITS.capacity.min} to ${LIMITS.capacity.max} bottles` };
    }
    summary.push(`shelf ${r.shelf} zone ${r.zone ?? 1}: ${zone.capacity} → ${r.capacity} bottles`);
    zone.capacity = r.capacity;
  }

  for (const fr of edit.front ?? []) {
    const shelf = shelves[fr.shelf - 1];
    if (!shelf) return { ok: false, error: `there is no shelf ${fr.shelf}` };
    const bottles = Math.round(fr.bottles);
    if (bottles < 0 || bottles > LIMITS.capacity.max) return { ok: false, error: `a front row holds 1 to ${LIMITS.capacity.max} bottles (0 removes it)` };
    const front = frontZone(shelf.zones);
    if (front && bottles === 0) {
      shelf.zones = shelf.zones.slice(0, -1);
      summary.push(`shelf ${fr.shelf}: front row removed`);
    } else if (front) {
      summary.push(`shelf ${fr.shelf} front row: ${front.capacity} → ${bottles} bottles`);
      front.capacity = bottles;
    } else if (bottles > 0) {
      if (shelf.zones.length >= LIMITS.zonesPerShelf.max) return { ok: false, error: `shelf ${fr.shelf} already has ${LIMITS.zonesPerShelf.max} zones` };
      shelf.zones = [...shelf.zones, { kind: "row", capacity: bottles, label: FRONT_LABEL }];
      summary.push(`shelf ${fr.shelf}: ${bottles} bottles across the front`);
    }
  }

  const remove = new Set(edit.remove_shelves ?? []);
  for (const n of remove) {
    const shelf = f.shelves[n - 1];
    if (!shelf) return { ok: false, error: `there is no shelf ${n}` };
    if (shelf.zones.some((z) => z.bottles.length > 0)) return { ok: false, error: `shelf ${n} has bottles: move them first (suggest_move)` };
    summary.push(`shelf ${n} removed`);
  }
  const kept = shelves.filter((_, i) => !remove.has(i + 1));

  for (const a of edit.add_shelves ?? []) {
    kept.push(makeShelf(a));
    summary.push(`a new shelf at the bottom (${a.levels?.length ? [a.levels, a.back_levels ?? []].filter((l) => l.length).map((l) => l.join("+")).join(", behind it ") : `${a.arrangement ?? "oneRow"}, ${fit(a.size ?? 6)}`}${a.front ? ` + ${fit(a.front)} in front` : ""})`);
  }

  if (kept.length < LIMITS.shelves.min || kept.length > LIMITS.shelves.max) {
    return { ok: false, error: `a fridge has ${LIMITS.shelves.min} to ${LIMITS.shelves.max} shelves` };
  }
  // Bottles keep their place, or get a free one on the same shelf.
  const before = f.shelves.flatMap((s) => s.zones.map((z) => ({ ...z, bottles: z.bottles.map((b, i) => ({ id: b.id ?? `${z.id}:${i}`, slot: b.slot })) })));
  const { places, leaving } = planBottles(before, kept.map((s) => s.zones));
  if (leaving > 0) {
    return { ok: false, error: `this would take ${leaving} bottle(s) out of the fridge. Ask the user to do it on the site (fridge settings), or move those bottles first` };
  }
  const name = edit.name?.trim() || f.name;
  if (name !== f.name) summary.push(`renamed to "${name}"`);
  const brand = edit.brand === undefined ? (f.brand ?? null) : edit.brand.trim() || null;
  const model = edit.model === undefined ? (f.model ?? null) : edit.model.trim() || null;
  if (brand !== (f.brand ?? null) || model !== (f.model ?? null)) summary.push(`model: ${[brand, model].filter(Boolean).join(" ") || "none"}`);
  if (summary.length === 0) return { ok: false, error: "nothing to change" };
  return { ok: true, shelves: kept.map((s) => ({ ...s, zones: s.zones.map(({ id, kind, capacity, label }) => ({ ...(id && { id }), kind, capacity, label })) })), name, brand, model, summary, places };
}

/** The catalog's brands as an AI reads them off the fridge (in Latin letters). */
const BRAND_NAMES: Record<string, string> = { "לנדרס": "Landers", "וינופו": "Vinopo", "האייר": "Haier", "קאסו": "Caso", "ויין בר": "WineBar", "יורוקייב": "EuroCave" };

export type NewFridge = {
  name: string;
  kind?: "fridge" | "cabinet";
  brand?: string;
  model?: string;
  /** Shelves from the top, as the AI counted them (from a photo or the user's words). */
  shelves?: ShelfInput[];
};

export type NewFridgeResult =
  | { ok: true; name: string; kind: "fridge" | "cabinet"; brand: string | null; model: string | null; shelves: FridgeShelfJson[]; fromCatalog: boolean; summary: string }
  | { ok: false; error: string };

/**
 * A new fridge or cabinet for create_fridge(), as the AI describes it. The
 * shelves it counted win; without them a known model gets the same starting
 * layout as the site's model picker. A cabinet has no brand or model.
 */
export function buildNewFridge(input: NewFridge, catalog: { brand: string; models: ModelSpec[] }[], taken: string[]): NewFridgeResult {
  const name = input.name.trim();
  if (!name || name.length > LIMITS.name) return { ok: false, error: `the name must be 1 to ${LIMITS.name} characters` };
  if (taken.some((t) => t.trim().toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: `there is already a fridge called "${name}": pick another name, or change that one with edit_fridge` };
  }
  const kind = input.kind ?? "fridge";
  let brand = kind === "cabinet" ? null : input.brand?.trim() || null;
  const model = kind === "cabinet" ? null : input.model?.trim() || null;
  const lower = (s: string) => s.toLowerCase().replace(/[\s-]/g, "");
  const asked = brand;
  const known = asked ? catalog.find((b) => lower(b.brand) === lower(asked) || lower(BRAND_NAMES[b.brand] ?? "") === lower(asked)) : undefined;
  const spec = known && model ? known.models.find((m) => lower(m.model) === lower(model)) : undefined;
  if (known) brand = known.brand; // as the site's picker names it

  let shelves: FridgeShelfJson[];
  if (input.shelves?.length) {
    shelves = input.shelves.map(makeShelf);
  } else if (spec) {
    shelves = estimateShelves(spec) as FridgeShelfJson[];
  } else {
    return {
      ok: false,
      error: brand && model
        ? `"${brand} ${model}" is not in the app's model list, so pass the shelves you count (from the photo, or ask the user)`
        : "pass the shelves (from the top: arrangement and bottles per row), or a brand and model from the app's list",
    };
  }
  if (shelves.length < LIMITS.shelves.min || shelves.length > LIMITS.shelves.max) {
    return { ok: false, error: `a fridge has ${LIMITS.shelves.min} to ${LIMITS.shelves.max} shelves` };
  }
  const total = shelves.reduce((n, s) => n + s.zones.reduce((m, z) => m + z.capacity, 0), 0);
  const how = input.shelves?.length ? "the shelves you gave" : `the app's layout for ${brand} ${model}`;
  return { ok: true, name, kind, brand, model, shelves, fromCatalog: !input.shelves?.length, summary: `${shelves.length} shelves, ${total} bottles (${how})` };
}
