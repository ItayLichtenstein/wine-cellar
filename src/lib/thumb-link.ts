/**
 * Label thumbnails by link instead of inline (row 94). The fridge used to
 * send every bottle's ~7KB thumbnail on every load; now it sends a short
 * link per wine, and the phone keeps the image in its own cache until the
 * wine changes (the link carries the wine's updated_at, so a new photo is a
 * new link). Cleared on sign-out (/api/clear-cache).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isWineId(id: string): boolean {
  return UUID.test(id);
}

/** The thumbnail link of a wine, or null if it has no label photo. */
export function thumbLink(wine: { id: string; label_image_path: string | null; updated_at: string }): string | null {
  if (!wine.label_image_path) return null;
  return `/api/thumb/${wine.id}?v=${Date.parse(wine.updated_at)}`;
}

/** The image inside a thumbnail data: URL, or null if it is not one we wrote. */
export function decodeThumb(dataUrl: string | null): { type: string; bytes: Buffer } | null {
  const m = dataUrl?.match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/);
  return m ? { type: m[1], bytes: Buffer.from(m[2], "base64") } : null;
}
