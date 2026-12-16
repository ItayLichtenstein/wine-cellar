import { currencySymbol, type CurrencySymbol } from "./currency";
import type { ListBottle } from "./bottle-list";
import type { Locale } from "@/i18n/locales";
import { whereLabel } from "./where";
import type { CriticScore } from "./wine-extra";
import { drinkState } from "./drink-state";
import type { ZoneKind } from "./fridge-layout";
import type { FridgeView, LooseBottle, PlacedBottle } from "./fridges";

/** What shared_cellar(token) returns (see migrations 0021, 0027, 0030, 0049). No notes, ratings or history. */
export type SharedCellarJson = {
  names: string[];
  hide_prices: boolean;
  currency?: string | null; // since migration 0076; none = shekels
  fridges: {
    id: string;
    name: string;
    brand: string | null;
    kind?: string; // since migration 0049; older answers are drawn as a fridge
    model: string | null;
    shelves: { id: string; zones: { id: string; kind: string; capacity: number; label: string | null }[] }[];
  }[];
  bottles: {
    id: string;
    status: "stored" | "unplaced" | "in_transit";
    zone_id: string | null;
    slot: number | null;
    shelf: number | null;
    year: number | null;
    drink_from: number | null;
    drink_to: number | null;
    peak_from: number | null;
    peak_to: number | null;
    winery: string;
    name: string;
    type: string;
    country: string | null;
    kosher: ListBottle["kosher"];
    shape: ListBottle["shape"];
    thumb: string | null;
    grape: string | null;
    region: string | null;
    alcohol: number | null;
    body?: ListBottle["body"]; // since migration 0049
    critics: CriticScore[];
    price: number | null;
  }[];
};

/** A bottle as the guest's card shows it: the list row plus public facts about the wine. */
export type SharedBottle = ListBottle & {
  grape: string;
  region: string;
  alcohol: number | null;
  critics: CriticScore[];
  drinkFrom: number | null;
  drinkTo: number | null;
  peakFrom: number | null;
  peakTo: number | null;
  thumb: string | null;
};

export type SharedCellar = {
  names: string[];
  hidePrices: boolean;
  currency: CurrencySymbol;
  fridges: FridgeView[];
  loose: LooseBottle[];
  bottles: SharedBottle[];
};

/**
 * The guest's JSON → the same shapes the app's own loaders return, so the
 * guest page reuses the fridge and list components. Pure, so it is tested.
 */
export function fromSharedCellar(json: SharedCellarJson, year: number, locale: Locale = "he"): SharedCellar {
  const placed = new Map<string, PlacedBottle[]>();
  const loose: LooseBottle[] = [];
  const bottles: SharedBottle[] = [];

  for (const b of json.bottles) {
    const window = { drinkFrom: b.drink_from, drinkTo: b.drink_to, peakFrom: b.peak_from, peakTo: b.peak_to };
    const state = drinkState(window, year);
    const title = `${b.winery} – ${b.name}`;
    if (b.status === "stored" && b.zone_id) {
      const list = placed.get(b.zone_id) ?? [];
      list.push({ id: b.id, slot: b.slot, year: b.year, state, title, winery: b.winery, label: b.name, thumb: b.thumb ?? null });
      placed.set(b.zone_id, list);
    } else if (b.status !== "stored") {
      loose.push({ id: b.id, status: b.status, year: b.year, state, title, winery: b.winery, name: b.name });
    }
    bottles.push({
      id: b.id,
      status: b.status,
      vintageId: `${b.winery}|${b.name}|${b.year ?? "NV"}`, // groups the list rows; no ids of vintages are shared
      winery: b.winery,
      name: b.name,
      type: b.type,
      year: b.year,
      country: b.country ?? "",
      kosher: b.kosher,
      shape: b.shape,
      body: b.body ?? null,
      state,
      drinkBy: b.peak_to ?? b.drink_to,
      price: b.price,
      where: whereLabel(b.status, b.shelf, locale),
      grape: b.grape ?? "",
      region: b.region ?? "",
      alcohol: b.alcohol ?? null,
      critics: b.critics ?? [],
      ...window,
      thumb: b.thumb ?? null,
    });
  }

  return {
    names: json.names,
    hidePrices: json.hide_prices,
    currency: currencySymbol(json.currency),
    fridges: json.fridges.map((f) => ({
      id: f.id,
      name: f.name,
      brand: f.brand,
      kind: f.kind === "cabinet" ? "cabinet" : "fridge",
      model: f.model,
      shelves: f.shelves.map((s) => ({
        id: s.id,
        zones: s.zones.map((z) => ({
          id: z.id,
          kind: z.kind as ZoneKind,
          capacity: z.capacity,
          label: z.label ?? "",
          bottles: placed.get(z.id) ?? [],
        })),
      })),
    })),
    loose,
    bottles,
  };
}
