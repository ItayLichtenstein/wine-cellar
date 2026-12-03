/**
 * Called on sign-out: the browser drops everything it cached for this site,
 * label thumbnails included (row 94), so the next person on a shared phone
 * starts clean.
 */
export async function POST() {
  return new Response(null, { status: 204, headers: { "Clear-Site-Data": '"cache"', "Cache-Control": "no-store" } });
}
