import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { LABEL_BUCKET } from "@/lib/label-image";
import { isWineId } from "@/lib/thumb-link";
import { fetchLabelImage } from "@/lib/web-image";

const NONE = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * The uncut original of a wine's label photo from the web, for "Edit the
 * photo": downloaded again from the photo's source link (kept with the photo),
 * so no second copy is stored. The frame header says where the current cut
 * sits in it (thousandths). RLS decides whether the user may see the wine;
 * the link comes from our own stored photo, never from the request.
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/label-original/[wineId]">) {
  const { wineId } = await ctx.params;
  if (!isWineId(wineId)) return NONE();
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims) return NONE();
  const { data: wine } = await supabase.from("wines").select("label_image_path").eq("id", wineId).maybeSingle();
  if (!wine?.label_image_path) return NONE();
  const { data: info } = await supabase.storage.from(LABEL_BUCKET).info(wine.label_image_path);
  const meta = (info?.metadata ?? {}) as Record<string, unknown>;
  if (typeof meta.source !== "string") return NONE();
  const img = await fetchLabelImage(meta.source, null);
  if (!img.ok || !img.original) return NONE();
  const frame = typeof meta.frame === "string" && /^\d{1,4},\d{1,4},\d{1,4},\d{1,4}$/.test(meta.frame) ? meta.frame : "";
  return new Response(new Uint8Array(img.original), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Label-Frame": frame,
      // The user's own data: their next hand cut keeps it, so it can be edited again.
      "X-Label-Source": encodeURIComponent(meta.source),
    },
  });
}
