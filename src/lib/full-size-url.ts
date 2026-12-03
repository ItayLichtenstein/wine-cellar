// Shops often link a small thumbnail of the product photo, with the size in
// the file name or the query. The same photo at full size is usually one
// small change away, so the server tries that first.

/** The full-size version of a thumbnail link, or null when the link has no known size marker. */
export function fullSizeUrl(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  const before = url.toString();
  // Vivino: ..._pb_x300.png -> ..._pb_x960.png (their largest).
  if (url.hostname.endsWith("vivino.com")) {
    url.pathname = url.pathname.replace(/_x(\d{2,3})(\.(?:png|jpe?g|webp))$/i, (m, size, ext) => (Number(size) < 960 ? `_x960${ext}` : m));
    return url.toString() === before ? null : url.toString();
  }
  // Shopify: name_300x300.jpg, name_x300.jpg, name_300x.jpg, name_medium.jpg -> name.jpg
  url.pathname = url.pathname.replace(/_(?:\d+x\d*|x\d+|pico|icon|thumb|small|compact|medium|large|grande)(@2x)?(\.(?:png|jpe?g|webp))$/i, "$2");
  // WordPress / WooCommerce: name-300x450.jpg -> name.jpg
  url.pathname = url.pathname.replace(/-\d{2,4}x\d{2,4}(\.(?:png|jpe?g|webp))$/i, "$1");
  // Image services: ?width=300, ?w=300, ?h=200, ?size=small
  for (const key of ["width", "w", "height", "h", "size", "resize"]) url.searchParams.delete(key);
  const after = url.toString();
  return after === before ? null : after;
}
