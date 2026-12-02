import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { decodeThumb, isWineId } from "@/lib/thumb-link";

const NOT_FOUND = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * One wine's label thumbnail as an image (row 94). RLS decides whether the
 * signed-in user may see the wine (their cellar, or a friend's). The link
 * changes whenever the wine does, so the phone may keep it for good.
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/thumb/[wineId]">) {
  const { wineId } = await ctx.params;
  if (!isWineId(wineId)) return NOT_FOUND();
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims) return NOT_FOUND();
  const { data } = await supabase.from("wines").select("label_thumb").eq("id", wineId).maybeSingle();
  const thumb = decodeThumb(data?.label_thumb ?? null);
  // Not made yet (the home page makes missing ones): try again next time.
  if (!thumb) return NOT_FOUND();
  return new Response(new Uint8Array(thumb.bytes), {
    headers: {
      "Content-Type": thumb.type,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
