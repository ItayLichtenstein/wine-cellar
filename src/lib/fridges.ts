import { personName } from "./person-name";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BOTTLE_SIZES, type BottleSize } from "./bottle-size";
import type { Locale } from "@/i18n/locales";
import { placeLine, whereLabel } from "./where";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

/** A database client: the signed-in user's (default) or an AI's token (MCP). */
export type Db = SupabaseClient<Database>;
import type { ZoneKind } from "@/lib/fridge-layout";
import { drinkState, type DrinkState } from "@/lib/drink-state";
import { shownScore } from "@/lib/shown-score";
import { thumbLink } from "@/lib/thumb-link";

/** A bottle sitting in a zone (a slot number in a row, none in a stack). */
export type PlacedBottle = {
  id: string;
  slot: number | null;
  year: number | null;
  state: DrinkState;
  title: string; // "יקב – שם"
  winery: string;
  label: string; // the labels view without a photo: the wine's name, as the user wrote it
  thumb: string | null; // link to the label thumbnail (/api/thumb, row 94)
};

export type ZoneView = {
  id: string;
  kind: ZoneKind;
  capacity: number;
  label: string;
  bottles: PlacedBottle[];
};

export type FridgeView = {
  id: string;
  name: string;
  brand: string | null;
  model: string | null;
  /** A cabinet or shelf unit instead of a wine fridge: drawn in wood, no brand. */
  kind: "fridge" | "cabinet";
  shelves: { id: string; zones: ZoneView[] }[];
};

/**
 * The fridges of a cellar: layout plus the bottles in it. The cellar filter
 * says which cellar we want; RLS says whether we may (ADR 0008).
 */
export async function getFridges(cellarId: string, db?: Db, { thumbs = true }: { thumbs?: boolean } = {}): Promise<FridgeView[]> {
  const supabase = db ?? (await createClient());
  // A thumbnail is ~7KB per bottle, ~28 times the rest of the row, so the
  // fridge sends a link to it, which the phone keeps in its cache (row 94).
  // Callers that never draw it (the AI tools) skip even that (row 93).
  const wine = thumbs ? "wines(id, winery, name, label_image_path, updated_at)" : "wines(winery, name)";

  const [fridgesRes, bottlesRes] = await Promise.all([
    supabase
      .from("fridges")
      .select("id, name, brand, model, kind, position, shelves(id, position, shelf_zones(id, position, kind, capacity, label))")
      .eq("cellar_id", cellarId)
      .order("position")
      .order("created_at"), // ties (equal positions) keep a stable order
    supabase
      .from("bottles")
      .select(`id, zone_id, slot, wine_vintages(year, drink_from, drink_to, peak_from, peak_to, ${wine})`)
      .eq("cellar_id", cellarId)
      .eq("status", "stored"),
  ]);
  if (fridgesRes.error || bottlesRes.error) throw new Error("Could not load fridges");

  // The year is read per request (createClient already marked it dynamic).
  const year = new Date().getFullYear();

  const byZone = new Map<string, PlacedBottle[]>();
  for (const b of bottlesRes.data) {
    const v = b.wine_vintages;
    if (!b.zone_id || !v) continue;
    const list = byZone.get(b.zone_id) ?? [];
    list.push({
      id: b.id,
      slot: b.slot,
      year: v.year,
      state: drinkState(
        { drinkFrom: v.drink_from, drinkTo: v.drink_to, peakFrom: v.peak_from, peakTo: v.peak_to },
        year,
      ),
      title: v.wines ? `${v.wines.winery} – ${v.wines.name}` : "",
      winery: v.wines?.winery ?? "",
      label: v.wines?.name ?? "",
      thumb: v.wines && "label_image_path" in v.wines ? thumbLink(v.wines) : null,
    });
    byZone.set(b.zone_id, list);
  }

  return fridgesRes.data.map((f) => ({
    id: f.id,
    name: f.name,
    brand: f.brand,
    model: f.model,
    kind: f.kind === "cabinet" ? "cabinet" : "fridge",
    shelves: [...f.shelves]
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        id: s.id,
        zones: [...s.shelf_zones]
          .sort((a, b) => a.position - b.position)
          .map((z) => ({
            id: z.id,
            kind: z.kind as ZoneKind,
            capacity: z.capacity,
            label: z.label ?? "",
            bottles: byZone.get(z.id) ?? [],
          })),
      })),
  }));
}

/**
 * Winery + name of every wine in the cellar, for autocomplete, and whether
 * it has bottles in the cellar now (a wine can also be only in the Wishlist,
 * or have every bottle drunk).
 */
export async function getWineNames(cellarId: string): Promise<{ winery: string; name: string; type: Database["public"]["Enums"]["wine_type"]; inCellar: boolean }[]> {
  const supabase = await createClient();
  const [wines, bottles] = await Promise.all([
    supabase.from("wines").select("id, winery, name, type").eq("cellar_id", cellarId).order("winery"),
    supabase.from("bottles").select("wine_vintages(wine_id)").eq("cellar_id", cellarId).neq("status", "consumed"),
  ]);
  if (wines.error || bottles.error) throw new Error("Could not load wines");
  const withBottles = new Set(bottles.data.map((b) => b.wine_vintages?.wine_id));
  return wines.data.map((w) => ({ winery: w.winery, name: w.name, type: w.type, inCellar: withBottles.has(w.id) }));
}

/** A bottle that is not in a fridge: outside it, or still on its way. */
export type LooseBottle = {
  id: string;
  status: "unplaced" | "in_transit";
  year: number | null;
  state: DrinkState;
  title: string;
  winery: string;
  name: string;
  /** The drinking window; not in a shared cellar's list. */
  drinkFrom?: number | null;
  drinkTo?: number | null;
};

export async function getLooseBottles(cellarId: string, db?: Db): Promise<LooseBottle[]> {
  const supabase = db ?? (await createClient());
  const { data, error } = await supabase
    .from("bottles")
    .select("id, status, wine_vintages(year, drink_from, drink_to, peak_from, peak_to, wines(winery, name))")
    .eq("cellar_id", cellarId)
    .in("status", ["unplaced", "in_transit"])
    .order("added_on", { ascending: false });
  if (error) throw new Error("Could not load bottles");

  const year = new Date().getFullYear();
  return data.map((b) => {
    const v = b.wine_vintages;
    return {
      id: b.id,
      status: b.status as LooseBottle["status"],
      year: v?.year ?? null,
      state: v
        ? drinkState({ drinkFrom: v.drink_from, drinkTo: v.drink_to, peakFrom: v.peak_from, peakTo: v.peak_to }, year)
        : "none",
      title: v?.wines ? `${v.wines.winery} – ${v.wines.name}` : "",
      winery: v?.wines?.winery ?? "",
      name: v?.wines?.name ?? "",
      drinkFrom: v?.drink_from ?? null,
      drinkTo: v?.drink_to ?? null,
    };
  });
}

// One-to-one joins over composite foreign keys may come back as a list.
const one = <T,>(x: T | T[] | null | undefined): T | undefined => (Array.isArray(x) ? x[0] : (x ?? undefined));

type JoinedShelf = { position: number; fridges: { id: string; name: string } | null };

/** The joined `shelf_zones(label, shelves(position, fridges(id, name)))` of a bottle, as its three parts. */
function placeOf(zones: unknown) {
  const zone = one(zones as { label: string; shelves: JoinedShelf | null } | null);
  const shelf = one(zone?.shelves);
  return { zone, shelf, fridge: one(shelf?.fridges) };
}

/** Every bottle still in the cellar (stored, outside the fridge, on its way), for the list page. */
export async function getCellarBottles(cellarId: string, db?: Db, locale: Locale = "he"): Promise<import("./bottle-list").ListBottle[]> {
  const supabase = db ?? (await createClient());
  const { data, error } = await supabase
    .from("bottles")
    .select(
      "id, status, slot, note, bottle_prices(paid, regular), shelf_zones(label, shelves(position, fridges(id, name))), wine_vintages(id, year, drink_from, drink_to, peak_from, peak_to, wines(winery, name, type, country, kosher, shape, body))",
    )
    .eq("cellar_id", cellarId)
    .neq("status", "consumed");
  if (error) throw new Error("Could not load bottles");

  const year = new Date().getFullYear();
  // The fridge is named only when the bottles stand in more than one.
  const manyFridges = new Set(data.flatMap((b) => placeOf(b.shelf_zones).fridge?.id ?? [])).size > 1;

  return data.flatMap((b) => {
    const v = b.wine_vintages;
    const w = v?.wines;
    if (!v || !w) return [];
    const price = one(b.bottle_prices as unknown as { paid: number | null; regular: number | null } | null);
    const { zone, shelf, fridge } = placeOf(b.shelf_zones);
    const status = b.status as "stored" | "unplaced" | "in_transit";
    return [
      {
        id: b.id,
        status,
        vintageId: v.id,
        winery: w.winery,
        name: w.name,
        type: w.type,
        year: v.year,
        country: w.country ?? "",
        kosher: w.kosher,
        shape: w.shape,
        body: w.body,
        state: drinkState({ drinkFrom: v.drink_from, drinkTo: v.drink_to, peakFrom: v.peak_from, peakTo: v.peak_to }, year),
        drinkBy: v.peak_to ?? v.drink_to,
        price: price?.regular ?? price?.paid ?? null,
        where: whereLabel(status, shelf?.position, locale),
        place: shelf ? placeLine({ fridge: manyFridges ? fridge?.name : undefined, shelf: shelf.position, zone: zone?.label ?? "", slot: b.slot }, locale) : null,
        note: b.note ?? "",
      },
    ];
  });
}

export type HistoryEntry = {
  id: string;
  tastedOn: string; // YYYY-MM-DD
  wineId: string | null; // null in the guest view (no wine pages there)
  title: string;
  year: number | null;
  place: string;
  notes: string;
  score: number | null; // the household's rating of that wine (or vintage), out of 5
  fromCellar: boolean; // a bottle we drank (false: a rating added from outside the cellar)
  vintageId: string | null;
};

/** Bottles we drank, newest first. */
export async function getHistory(cellarId: string, db?: Db): Promise<HistoryEntry[]> {
  const supabase = db ?? (await createClient());
  const [tastings, ratings] = await Promise.all([
    supabase
      .from("tastings")
      .select("id, tasted_on, place, notes, wine_id, vintage_id, bottle_id, wine_vintages(year), wines(winery, name)")
      .eq("cellar_id", cellarId)
      .order("tasted_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("ratings").select("wine_id, vintage_id, score").eq("cellar_id", cellarId),
  ]);
  if (tastings.error || ratings.error) throw new Error("Could not load history");
  const scores = ratings.data.map((r) => ({ wineId: r.wine_id, vintageId: r.vintage_id, score: r.score }));
  return tastings.data.map((t) => ({
    id: t.id,
    tastedOn: t.tasted_on,
    wineId: t.wine_id,
    title: t.wines ? `${t.wines.winery} – ${t.wines.name}` : "",
    year: t.wine_vintages?.year ?? null,
    place: t.place ?? "",
    notes: t.notes ?? "",
    score: shownScore(scores, t.wine_id, t.vintage_id),
    fromCellar: t.bottle_id !== null,
    vintageId: t.vintage_id,
  }));
}

export type WinePage = {
  id: string;
  winery: string;
  name: string;
  type: string;
  grape: string;
  country: string;
  region: string;
  labelPath: string | null;
  vintages: {
    id: string;
    year: number | null;
    state: DrinkState;
    drinkFrom: number | null;
    drinkTo: number | null;
    inCellar: number;
    drunk: number;
    firstBottleId: string | null; // to open a bottle card from the page
    /** Where that bottle stands, with the fridge's name; null = not in a fridge. */
    firstBottlePlace: string | null;
    /** Bottles in the cellar by size, once any of them has one set (unset = standard); empty otherwise. */
    sizes: { size: BottleSize; count: number }[];
  }[];
  ratings: { score: number; year: number | null; rater: string | null }[];
  tastings: { id: string; tastedOn: string; year: number | null; place: string; notes: string }[];
};

/** One wine of a cellar with all its vintages, ratings and history. */
export async function getWine(cellarId: string, id: string, locale: Locale): Promise<WinePage | null> {
  const supabase = await createClient();
  const { data: w } = await supabase
    .from("wines")
    .select(
      "id, winery, name, type, grape, country, region, label_image_path, wine_vintages(id, year, drink_from, drink_to, peak_from, peak_to, bottles(id, status, size, slot, shelf_zones(label, shelves(position, fridges(id, name))))), ratings(score, vintage_id, profiles(display_name)), tastings(id, tasted_on, place, notes, vintage_id)",
    )
    .eq("id", id)
    .eq("cellar_id", cellarId)
    .maybeSingle();
  if (!w) return null;

  const year = new Date().getFullYear();
  const yearOf = new Map(w.wine_vintages.map((v) => [v.id, v.year]));
  return {
    id: w.id,
    winery: w.winery,
    name: w.name,
    type: w.type,
    grape: w.grape ?? "",
    country: w.country ?? "",
    region: w.region ?? "",
    labelPath: w.label_image_path,
    vintages: [...w.wine_vintages]
      .sort((a, b) => (b.year ?? -Infinity) - (a.year ?? -Infinity))
      .map((v) => {
        const open = v.bottles.filter((b) => b.status !== "consumed");
        const { zone, shelf, fridge } = placeOf(open[0]?.shelf_zones);
        return {
          id: v.id,
          year: v.year,
          state: drinkState({ drinkFrom: v.drink_from, drinkTo: v.drink_to, peakFrom: v.peak_from, peakTo: v.peak_to }, year),
          drinkFrom: v.drink_from,
          drinkTo: v.drink_to,
          inCellar: open.length,
          drunk: v.bottles.length - open.length,
          firstBottleId: open[0]?.id ?? v.bottles[0]?.id ?? null,
          firstBottlePlace: shelf ? placeLine({ fridge: fridge?.name, shelf: shelf.position, zone: zone?.label ?? "", slot: open[0].slot }, locale) : null,
          sizes: open.some((b) => b.size)
            ? BOTTLE_SIZES.map((size) => ({ size, count: open.filter((b) => (b.size ?? "standard") === size).length })).filter((s) => s.count > 0)
            : [],
        };
      }),
    ratings: w.ratings.map((r) => ({
      score: r.score,
      year: r.vintage_id ? (yearOf.get(r.vintage_id) ?? null) : null,
      rater: r.profiles ? personName(r.profiles.display_name, locale) : null,
    })),
    tastings: [...w.tastings]
      .sort((a, b) => b.tasted_on.localeCompare(a.tasted_on))
      .map((t) => ({
        id: t.id,
        tastedOn: t.tasted_on,
        year: t.vintage_id ? (yearOf.get(t.vintage_id) ?? null) : null,
        place: t.place ?? "",
        notes: t.notes ?? "",
      })),
  };
}
