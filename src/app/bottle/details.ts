import { SHEKEL, money, type CurrencySymbol } from "@/lib/currency";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/database.types";
import { he, type Dictionary } from "@/i18n/he";
import { LABEL_BUCKET } from "@/lib/label-image";
import { type PersonalRating, type WineExtra } from "@/lib/wine-extra";
import { toBottleDetails, type BottleCardJson } from "./card-json";
import type { BottleSize } from "@/lib/bottle-size";
import { withOneRetry } from "@/lib/with-timeout";

export type WineType = Database["public"]["Enums"]["wine_type"];

/** Everything the bottle card shows, flattened from wine → vintage → bottle. */
export type BottleDetails = {
  id: string;
  status: Database["public"]["Enums"]["bottle_status"];
  /** Where it stands now, so "Undo" after drinking can put it back. */
  zoneId: string | null;
  slot: number | null;
  wineId: string;
  vintageId: string;
  winery: string;
  name: string;
  type: WineType;
  year: number | null;
  drinkFrom: number | null;
  drinkTo: number | null;
  peakFrom: number | null;
  peakTo: number | null;
  paid: number | null;
  regular: number | null;
  isGift: boolean;
  note: string;
  /** "" = not said (a regular bottle, nothing shown). */
  size: BottleSize | "";
  vintageRating: number | null;
  wineRating: number | null;
  /** Grape, country, critics, link… (the "more details" part of the forms). */
  extra: WineExtra;
  /** Years of every bottle of this wine still in the cellar (this one included). */
  wineYears: (number | null)[];
  cellarId: string;
  /** Path of the wine's label photo in the private "labels" bucket. */
  labelPath: string | null;
  /** A signed URL for that photo, fetched with the rest so the card needs no extra round trip. */
  labelUrl: string | null;
  /** The small label photo (data: URL), shown until the full one has loaded. */
  labelThumb: string | null;
  /** Each member's own score (when the household rates separately). */
  personalRatings: PersonalRating[];
  /** Full household members – the people who can rate. */
  members: { id: string; name: string }[];
  /** false for a viewer or a friend: the card is read-only (RLS enforces it anyway). */
  canEdit: boolean;
  /** A bottle in a friend's cellar: offers "add to my wishlist" instead of the wine page. */
  isFriend: boolean;
};

export const WINE_TYPES: { value: WineType; label: string; other?: true }[] = [
  { value: "red", label: "אדום" },
  { value: "white", label: "לבן" },
  { value: "rose", label: "רוזה" },
  { value: "orange", label: "כתום", other: true },
  { value: "sparkling", label: "מבעבע", other: true },
  { value: "dessert", label: "קינוח", other: true },
  { value: "fortified", label: "מחוזק (פורט, שרי)", other: true },
  { value: "other", label: "אחר", other: true },
];

export const inputClass = "rounded-lg border border-muted/80 bg-surface px-3 py-2 text-base";

/** Price as in the old app: "₪110 (₪90)" for a deal, "₪250 · מתנה" for a gift. */
export function formatPrice(d: Pick<BottleDetails, "paid" | "regular" | "isGift">, t: Dictionary = he, symbol: CurrencySymbol = SHEKEL): string {
  const price = (n: number) => money(n, symbol, 1);
  if (d.isGift) return d.regular ? `${price(d.regular)} · ${t.bottle.gift}` : t.bottle.gift;
  if (d.regular && d.paid !== null && d.paid !== d.regular) return `${price(d.regular)} (${price(d.paid)})`;
  if (d.paid !== null) return price(d.paid);
  if (d.regular) return price(d.regular);
  return "—";
}

/**
 * Loads one bottle with everything the card shows in one request
 * (bottle_card, row 102), then the photo link, which is usually cached.
 */
export async function loadBottleDetails(bottleId: string): Promise<BottleDetails> {
  const { data, error } = await createClient().rpc("bottle_card", { p_bottle_id: bottleId });
  if (error || !data) throw new Error("not found");
  const card = data as unknown as BottleCardJson;
  const path = card.wine.label_image_path;
  return toBottleDetails(card, path ? await signedLabelUrl(path) : null);
}

const intOrNull = (s: string) => (s.trim() === "" ? null : Number(s));

/**
 * Saves the "more details" part: wine + vintage fields and critics in one
 * transaction (update_wine_details), then the link on the given bottles.
 */
export async function saveExtra(wineId: string, vintageId: string, bottleIds: string[], e: WineExtra): Promise<boolean> {
  const supabase = createClient();
  const { error } = await supabase.rpc("update_wine_details", {
    p_wine_id: wineId,
    p_vintage_id: vintageId,
    p_grape: e.grape,
    p_country: e.country,
    p_region: e.region,
    p_kosher: e.kosher,
    p_shape: e.shape,
    // The generated types don't mark these as nullable; the function accepts null.
    p_alcohol: intOrNull(e.alcohol) as number,
    p_peak_from: intOrNull(e.peakFrom) as number,
    p_peak_to: intOrNull(e.peakTo) as number,
    p_window_source: (e.windowSource || null) as WindowSourceDb,
    p_critics: e.critics.map((c) => ({ critic: c.critic.trim(), score: c.score })),
    p_body: e.body, // "" clears it
  });
  if (error) return false;
  const { error: linkError } = await supabase
    .from("bottles")
    .update({ link_url: e.link.trim() || null })
    .in("id", bottleIds);
  return !linkError;
}

type WindowSourceDb = Database["public"]["Enums"]["window_source"];

/**
 * Signed label URLs, kept while still valid. A new signature is a new
 * address, so the browser would download the same photo again on every
 * opening; reusing it lets the second opening come from the browser's cache.
 */
const signedUrls = new Map<string, { url: string; until: number }>();
const SIGNED_FOR_S = 3600;

async function signedLabelUrl(path: string): Promise<string | null> {
  const hit = signedUrls.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data } = await createClient().storage.from(LABEL_BUCKET).createSignedUrl(path, SIGNED_FOR_S);
  if (!data?.signedUrl) return null;
  // Reused for at most 50 of its 60 minutes, so it never expires while shown.
  signedUrls.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}

/**
 * Loading that began when the finger touched a bottle (pointerdown), about
 * 100ms before the tap ends and the card asks for it. Each one is used once,
 * and only for a few seconds, so the card never shows old data.
 */
const early = new Map<string, { details: Promise<BottleDetails>; at: number }>();
const EARLY_FOR_MS = 5000;

/** Starts loading a bottle's card, and its label photo, before the tap ends. */
export function prefetchBottleDetails(bottleId: string): void {
  const hit = early.get(bottleId);
  if (hit && Date.now() - hit.at < EARLY_FOR_MS) return;
  const details = loadBottleDetails(bottleId).then(async (d) => {
    if (d.labelUrl) await preloadImage(d.labelUrl);
    return d;
  });
  details.catch(() => early.delete(bottleId));
  early.set(bottleId, { details, at: Date.now() });
}

/** The card's data with its label photo ready: the early load if there is a fresh one, otherwise a new load. */
export function takeBottleDetails(bottleId: string): Promise<BottleDetails> {
  const hit = early.get(bottleId);
  early.delete(bottleId);
  const load = () =>
    loadBottleDetails(bottleId).then(async (d) => {
      if (d.labelUrl) await preloadImage(d.labelUrl);
      return d;
    });
  // A request that never answers (a computer tab back from sleep) is tried
  // once more, then the card says it could not load instead of waiting forever.
  let first = true;
  return withOneRetry(() => {
    const fresh = first && hit && Date.now() - hit.at < EARLY_FOR_MS ? hit.details : load();
    first = false;
    return fresh;
  }, LOAD_LIMIT_MS);
}

/** How long one try at loading a card may take before it is tried again. */
const LOAD_LIMIT_MS = 8000;

/** How long the card waits for a photo before it opens without it. */
export const PHOTO_WAIT_MS = 700;

/** Resolves once the photo is decoded (or failed, or took too long). */
function preloadImage(src: string): Promise<void> {
  const img = new Image();
  img.src = src;
  const decoded = img.decode().catch(() => undefined);
  return Promise.race([decoded, new Promise<void>((r) => setTimeout(r, PHOTO_WAIT_MS))]);
}
