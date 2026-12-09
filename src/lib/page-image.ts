// The main product photo of a web page (pure, so it is tested). Shops and
// wineries mark it for link previews (Open Graph, Twitter cards), so an AI
// that found the wine's page does not need the image file's own address.

const KEYS = ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"];

/** Attributes of one tag, lower-cased names: `<meta property="og:image" content="…">`. */
function attributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? "";
  }
  return out;
}

// &amp; last, so "&amp;#47;" stays the text "&#47;" and is not decoded twice.
const decode = (s: string) =>
  s
    .replace(/&#x2F;/gi, "/")
    .replace(/&#47;/g, "/")
    .replace(/&amp;/g, "&")
    .trim();

/**
 * The page's product photo as an absolute https address, or null. Looks at
 * the schema.org product first, then Open Graph and Twitter meta tags, then
 * `<link rel="image_src">`.
 * The address is checked again (public https only) before it is fetched.
 */
export function findPageImage(html: string, pageUrl: string): string | null {
  return pageImage(html, pageUrl)?.url ?? null;
}

/**
 * The same, and whether it came from the page's product data (`product`).
 * A preview tag alone may be the site's own logo, the same on every page.
 */
export function pageImage(html: string, pageUrl: string, words: string[] = []): { url: string; product: boolean } | null {
  const head = html.slice(0, 500_000);
  const found = new Map<string, string>();
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attributes(m[0]);
    const key = (a.property ?? a.name ?? "").toLowerCase();
    if (KEYS.includes(key) && a.content && !found.has(key)) found.set(key, a.content);
  }
  for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
    const a = attributes(m[0]);
    if ((a.rel ?? "").toLowerCase() === "image_src" && a.href && !found.has("image_src")) found.set("image_src", a.href);
  }
  // The product photo in schema.org data comes first: the preview tags
  // (og:image) are often the shop's or winery's logo, or a marketing photo,
  // and an AI saved those as labels.
  const ld = ldImage(head) ?? namedImage(head, words);
  if (ld) found.set("ld", ld);
  for (const key of ["ld", ...KEYS, "image_src"]) {
    const raw = found.get(key);
    if (!raw) continue;
    try {
      const url = new URL(decode(raw), pageUrl);
      if (url.protocol === "https:") return { url: url.toString(), product: key === "ld" };
    } catch {
      // not an address: try the next tag
    }
  }
  return null;
}

/** The product photo in a page's schema.org data (`<script type="application/ld+json">`), or null. */
function ldImage(html: string): string | null {
  const pick = (v: unknown): string | null => {
    if (typeof v === "string") return v;
    if (Array.isArray(v)) return v.map(pick).find(Boolean) ?? null;
    if (v && typeof v === "object") return pick((v as { url?: unknown; contentUrl?: unknown }).url ?? (v as { contentUrl?: unknown }).contentUrl);
    return null;
  };
  const products: unknown[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    const type = ([] as unknown[]).concat(o["@type"] ?? []).map(String);
    if (type.includes("Product") && o.image) products.push(o.image);
    if (o["@graph"]) walk(o["@graph"]);
  };
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1]));
    } catch {
      // broken JSON: skip this block
    }
  }
  return products.map(pick).find(Boolean) ?? null;
}

// Words that say nothing about which wine a picture shows.
const COMMON = new Set(["wine", "wines", "winery", "vineyards", "vineyard", "estate", "domaine", "chateau", "the", "and", "red", "white", "rose", "dry", "de", "du", "des", "la", "le", "di", "del", "yayin", "יקב", "יין", "אדום", "לבן"]);

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** The telling words of a wine's winery and name, for namedImage. */
export function wineWords(winery: string, name: string): string[] {
  const words = fold(`${winery} ${name}`).split(/[^\p{L}\p{N}]+/u);
  return [...new Set(words.filter((w) => w.length >= 3 && !COMMON.has(w)))];
}

/**
 * A picture on the page whose alt text or title names this wine: review sites
 * and some shops (Decanter, for one) mark no product photo for link previews,
 * but show the bottle with the wine's name as its alt text (8 Dec 2026).
 * Needs two of the wine's words (one when it has only one), so a picture of
 * another wine on the same page does not count.
 */
function namedImage(html: string, words: string[]): string | null {
  if (words.length === 0) return null;
  const need = Math.min(2, words.length);
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const a = attributes(m[0]);
    const text = fold(decode(`${a.alt ?? ""} ${a.title ?? ""}`));
    if (words.filter((w) => text.includes(w)).length < need) continue;
    const src = largestInSrcset(a.srcset ?? a["data-srcset"]) ?? a["data-src"] ?? a["data-lazy-src"] ?? a.src;
    if (src && !src.startsWith("data:")) return src;
  }
  return null;
}

/** The widest candidate of a srcset ("a.jpg 300w, b.jpg 800w"), or null. */
function largestInSrcset(srcset: string | undefined): string | null {
  if (!srcset) return null;
  let best: { url: string; w: number } | null = null;
  for (const part of decode(srcset).split(",")) {
    const [url, size] = part.trim().split(/\s+/);
    const w = parseFloat(size ?? "") || 0;
    if (url && (!best || w > best.w)) best = { url, w };
  }
  return best?.url ?? null;
}
