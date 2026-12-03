import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/** Where a label photo the AI found is stored: `<cellar>/web-<uuid>.webp` (see web-image.ts). */
export const WEB_IMAGE_PATH = /^[0-9a-f-]{36}\/web-[0-9a-f-]{36}\.webp$/;

/**
 * Gives the wine of a just-added bottle the photo the AI found, unless the
 * wine already has one (never replace a photo the user took), with its
 * fridge thumbnail when the server made one. Otherwise the home page makes
 * it later in the browser (LabelThumbBackfill).
 */
export async function attachDraftImage(db: SupabaseClient<Database>, bottleId: string, image: string, thumb: string | null = null): Promise<void> {
  if (!image) return;
  const wineId = await wineOfBottle(db, bottleId);
  if (!wineId) return;
  await db.from("wines").update({ label_image_path: image, label_thumb: thumb }).eq("id", wineId).is("label_image_path", null);
}

/** The wine of a bottle, or null. */
export async function wineOfBottle(db: SupabaseClient<Database>, bottleId: string): Promise<string | null> {
  const { data } = await db.from("bottles").select("wine_vintages(wine_id)").eq("id", bottleId).single();
  return data?.wine_vintages?.wine_id ?? null;
}
