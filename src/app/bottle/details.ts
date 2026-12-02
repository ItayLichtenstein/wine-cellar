import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/database.types";
import { he, type Dictionary } from "@/i18n/he";
import { LABEL_BUCKET } from "@/lib/label-image";
import { EMPTY_EXTRA, type PersonalRating, type WineExtra } from "@/lib/wine-extra";
import { thumbLink } from "@/lib/thumb-link";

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

export const inputClass = "rounded-lg border border-muted/40 bg-surface px-3 py-2 text-base";

/** Price as in the old app: "₪110 (₪90)" for a deal, "₪250 · מתנה" for a gift. */
export function formatPrice(d: Pick<BottleDetails, "paid" | "regular" | "isGift">, t: Dictionary = he): string {
  const nis = (n: number) => `₪${n.toLocaleString("he-IL", { maximumFractionDigits: 1 })}`;
  if (d.isGift) return d.regular ? `${nis(d.regular)} · ${t.bottle.gift}` : t.bottle.gift;
  if (d.regular && d.paid !== null && d.paid !== d.regular) return `${nis(d.regular)} (${nis(d.paid)})`;
  if (d.paid !== null) return nis(d.paid);
  if (d.regular) return nis(d.regular);
  return "—";
}

/**
 * Loads one bottle with its wine, vintage, price and the household's ratings.
 * Two round trips: the bottle itself, then everything that depends on it at once.
 */
export async function loadBottleDetails(bottleId: string): Promise<BottleDetails> {
  const supabase = createClient();
  const { data: b, error } = await supabase
    .from("bottles")
    .select(
      "id, status, zone_id, slot, note, link_url, bottle_prices(paid, regular, is_gift), wine_vintages(id, year, drink_from, drink_to, peak_from, peak_to, alcohol, window_source, wine_id, critic_scores(critic, score), wines(winery, name, type, grape, country, region, kosher, shape, body, cellar_id, label_image_path, updated_at))",
    )
    .eq("id", bottleId)
    .single();
  if (error || !b.wine_vintages) throw new Error("not found");

  const v = b.wine_vintages;
  const cellarId = v.wines?.cellar_id ?? "";
  const labelPath = v.wines?.label_image_path ?? null;
  const [{ data: ratings }, { data: siblings }, { data: members }, { data: canEdit }, { data: isFriend }, signed] = await Promise.all([
    supabase.from("ratings").select("score, vintage_id, rater_id, profiles(display_name)").eq("wine_id", v.wine_id),
    supabase
      .from("bottles")
      .select("wine_vintages!inner(year, wine_id)")
      .eq("wine_vintages.wine_id", v.wine_id)
      .neq("status", "consumed"),
    supabase
      .from("cellar_members")
      .select("user_id, profiles(display_name)")
      .eq("cellar_id", cellarId)
      .eq("role", "member")
      .order("joined_at"),
    supabase.rpc("is_cellar_editor", { p_cellar_id: cellarId }),
    supabase.rpc("is_friend_cellar", { p_cellar_id: cellarId }),
    labelPath ? signedLabelUrl(labelPath) : null,
  ]);
  const shared = (ratings ?? []).filter((r) => r.rater_id === null);

  // One price per bottle, but the composite foreign key makes the generated
  // type a list – accept both shapes.
  const prices = b.bottle_prices as unknown;
  const price = (Array.isArray(prices) ? prices[0] : prices) as
    | { paid: number | null; regular: number | null; is_gift: boolean }
    | null
    | undefined;

  return {
    id: b.id,
    status: b.status,
    zoneId: b.zone_id,
    slot: b.slot,
    wineId: v.wine_id,
    vintageId: v.id,
    winery: v.wines?.winery ?? "",
    name: v.wines?.name ?? "",
    type: v.wines?.type ?? "red",
    year: v.year,
    drinkFrom: v.drink_from,
    drinkTo: v.drink_to,
    peakFrom: v.peak_from,
    peakTo: v.peak_to,
    paid: price?.paid ?? null,
    regular: price?.regular ?? null,
    isGift: price?.is_gift ?? false,
    note: b.note ?? "",
    vintageRating: shared.find((r) => r.vintage_id === v.id)?.score ?? null,
    wineRating: shared.find((r) => r.vintage_id === null)?.score ?? null,
    extra: {
      ...EMPTY_EXTRA,
      grape: v.wines?.grape ?? "",
      country: v.wines?.country ?? "",
      region: v.wines?.region ?? "",
      kosher: v.wines?.kosher ?? "unknown",
      shape: v.wines?.shape ?? "standard",
      body: v.wines?.body ?? "",
      alcohol: v.alcohol !== null ? String(v.alcohol) : "",
      peakFrom: v.peak_from ? String(v.peak_from) : "",
      peakTo: v.peak_to ? String(v.peak_to) : "",
      windowSource: v.window_source ?? "",
      critics: v.critic_scores ?? [],
      link: b.link_url ?? "",
    },
    wineYears: (siblings ?? []).map((x) => x.wine_vintages.year),
    cellarId,
    labelPath,
    labelUrl: signed,
    // The same link as in the fridge, so it usually comes from the phone's cache (row 94).
    labelThumb: v.wines ? thumbLink({ id: v.wine_id, label_image_path: v.wines.label_image_path, updated_at: v.wines.updated_at }) : null,
    personalRatings: (ratings ?? [])
      .filter((r) => r.rater_id !== null)
      .map((r) => ({ raterId: r.rater_id!, name: r.profiles?.display_name ?? "", score: r.score, vintageId: r.vintage_id })),
    members: (members ?? []).map((m) => ({ id: m.user_id, name: m.profiles?.display_name ?? "" })),
    canEdit: canEdit === true,
    isFriend: isFriend === true,
  };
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
  if (hit && Date.now() - hit.at < EARLY_FOR_MS) return hit.details;
  return loadBottleDetails(bottleId).then(async (d) => {
    if (d.labelUrl) await preloadImage(d.labelUrl);
    return d;
  });
}

/** How long the card waits for a photo before it opens without it. */
export const PHOTO_WAIT_MS = 700;

/** Resolves once the photo is decoded (or failed, or took too long). */
function preloadImage(src: string): Promise<void> {
  const img = new Image();
  img.src = src;
  const decoded = img.decode().catch(() => undefined);
  return Promise.race([decoded, new Promise<void>((r) => setTimeout(r, PHOTO_WAIT_MS))]);
}
