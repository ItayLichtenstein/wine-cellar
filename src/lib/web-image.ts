// Fetching a label photo from a link the AI found (server only). The AI
// never uploads anything itself: it gives a link, we fetch it safely,
// re-encode it like a camera photo, and store it in the cellar's own folder.

import { lookup, type LookupAddress } from "node:dns";
import { request } from "node:https";
import type { LookupFunction } from "node:net";
import sharp, { type Sharp } from "sharp";
import { checkImageUrl, isPublicAddress } from "./web-address";
import { pageImage } from "./page-image";
import { bottleBeside, bottleColumns, boxRect, labelWindow, lyingTurn, MAX_SIDE, notAPhoto, standsAlone, THUMB, THUMB_MAX_CHARS, frameRect, tooSmall, type LabelBox } from "./label-image";
import { fullSizeUrl } from "./full-size-url";

const MAX_BYTES = 5_000_000;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;
const MAX_PAGE_BYTES = 1_000_000;
const IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
// Some image hosts (CDNs) send photos without a proper type: these are
// accepted too, and decoding them proves whether they are really images.
const UNTYPED = ["application/octet-stream", "binary/octet-stream"];
const IMAGE_FILE = /\.(jpe?g|png|webp)$/i;

/**
 * Why a blocked link failed, and what to send instead. Shops often block
 * automatic downloads of their pages but almost never of their photos
 * (measured on real links, Dec 2026), so a blocked page points the AI to
 * the photo's own link.
 */
export function blockedReason(url: URL, status: number): string {
  return IMAGE_FILE.test(url.pathname)
    ? `this site blocks automatic downloads even of its photos (${status}): send a photo of this wine from another site`
    : `the site blocks automatic downloads of its pages (${status}). Send the photo's own link instead (the address of the image file itself, usually ending in .jpg, .png or .webp, e.g. from an image search): sites rarely block their photos`;
}
const PAGE_TYPES = ["text/html", "application/xhtml+xml"];
/** A link that does not exist (404, no such site) was almost always made up by the AI, not found. */
export const GUESSED =
  "this link does not exist (the page or site is not there): it was guessed, not found. Never build links yourself: run a real web or image search and send addresses exactly as the results show them";

/** `width`: the label's width in the saved photo, before any resizing. */
/**
 * A label photo ready to store. `original`: the whole photo it was cut from
 * (upright, background trimmed), and `frame`: where the cut sits in it, in
 * thousandths, so the user can widen the cut later ("Edit the photo").
 * `found`: the label was found on a bottle standing alone. False = the photo
 * is kept whole (a close-up of a label, or a scene: a shelf, a box, a hand).
 */
export type WebImage = { ok: true; webp: Buffer; width: number; original?: Buffer; frame?: LabelBox; found?: boolean } | { ok: false; reason: string };

/**
 * DNS lookup that refuses private addresses. It runs at connect time, so a
 * name that resolves to a public address when checked and a private one
 * when connecting (DNS rebinding) is still refused.
 */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { all: true }, (err, addresses: LookupAddress[]) => {
    if (err) return callback(err, "", 0);
    if (!addresses.length || addresses.some((a) => !isPublicAddress(a.address))) {
      return callback(Object.assign(new Error("private address"), { code: "EPRIVATE" }), "", 0);
    }
    if (options.all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

type Got = { ok: true; body: Buffer } | { ok: false; reason: string } | { redirect: string } | { page: string };

/** One request. A web page is read (its first 1MB) only when `pageAllowed`. */
function getOnce(url: URL, pageAllowed: boolean): Promise<Got> {
  return new Promise((resolve) => {
    const req = request(
      url,
      { method: "GET", lookup: publicLookup, timeout: TIMEOUT_MS, headers: { accept: "text/html,image/webp,image/png,image/jpeg;q=0.9,*/*;q=0.8", "user-agent": "Mozilla/5.0 (compatible; WineCellarApp/1.0; label photo)" } },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ redirect: new URL(res.headers.location, url).toString() });
        }
        if (status !== 200) {
          res.resume();
          const blocked = status === 401 || status === 403 || status === 429;
          return resolve({ ok: false, reason: blocked ? blockedReason(url, status) : status === 404 || status === 410 ? GUESSED : `the site answered ${status} (broken link)` });
        }
        const type = (res.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
        if (pageAllowed && PAGE_TYPES.includes(type)) {
          // The wine's page at a shop or winery: read the start of it to
          // find its product photo.
          const chunks: Buffer[] = [];
          let size = 0;
          res.on("data", (c: Buffer) => {
            size += c.length;
            chunks.push(c);
            if (size > MAX_PAGE_BYTES) {
              req.destroy();
              resolve({ page: Buffer.concat(chunks).toString("utf8") });
            }
          });
          res.on("end", () => resolve({ page: Buffer.concat(chunks).toString("utf8") }));
          res.on("error", () => resolve({ ok: false, reason: "the page could not be read" }));
          return;
        }
        if (!IMAGE_TYPES.includes(type) && !UNTYPED.includes(type)) {
          res.resume();
          return resolve({ ok: false, reason: "the link is not a JPEG/PNG/WebP image or a web page with one" });
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) {
            req.destroy();
            resolve({ ok: false, reason: "the image is larger than 5MB" });
          } else chunks.push(c);
        });
        res.on("end", () => resolve({ ok: true, body: Buffer.concat(chunks) }));
        res.on("error", () => resolve({ ok: false, reason: "the download failed" }));
      },
    );
    req.on("timeout", () => {
      req.destroy();
      resolve({ ok: false, reason: "the site took too long to answer" });
    });
    req.on("error", (e: NodeJS.ErrnoException) =>
      resolve({
        ok: false,
        reason:
          e.code === "EPRIVATE"
            ? "only public websites are accepted"
            : e.code === "ECONNRESET"
              ? "the site cut the connection (it may block automatic downloads): send a photo of this wine from another site"
              : e.code === "ENOTFOUND"
                ? GUESSED
                : "the site could not be reached",
      }),
    );
    req.end();
  });
}

/**
 * Downloads the image and re-encodes it. The link may be the image itself or
 * the wine's web page, whose product photo (og:image) is then fetched. Every
 * address on the way (redirects, the photo on the page) is checked again.
 */
export async function fetchLabelImage(link: string, currentWidth: number | null = null, words: string[] = []): Promise<WebImage> {
  // A thumbnail link: try the same photo at full size first.
  const big = fullSizeUrl(link);
  if (big) {
    const got = await fetchFrom(big, currentWidth, words);
    if (got.ok) return got;
  }
  return fetchFrom(link, currentWidth, words);
}

/** `words`: the wine's telling words (wineWords), to find its picture on a page without a marked product photo. */
async function fetchFrom(link: string, currentWidth: number | null, words: string[]): Promise<WebImage> {
  let current = link;
  let pageAllowed = true;
  // The page's photo as given, when its full-size version is tried first.
  let fallback: string | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS + 2; hop++) {
    const checked = checkImageUrl(current);
    if (!checked.ok) return checked;
    if (forbidsDownloads(checked.url)) {
      return { ok: false, reason: "Vivino forbids automatic downloads in its terms: use the wine's page at a shop or the winery instead" };
    }
    const got = await getOnce(checked.url, pageAllowed);
    if ("redirect" in got) {
      current = got.redirect;
      continue;
    }
    if ("page" in got) {
      const found = pageImage(got.page, checked.url.toString(), words);
      if (!found) return { ok: false, reason: "the page has no product photo (send the image file's own link instead)" };
      // Without product data the preview photo may be the site's own logo,
      // the same on its home page: that is not this wine.
      if (!found.product && (await siteImage(checked.url)) === found.url) {
        return { ok: false, reason: "the page's photo is the site's own logo or banner, not this wine (send the image file's own link, or the wine's own page at a shop)" };
      }
      const image = found.url;
      // Only one page: the photo it points to must be an image.
      current = fullSizeUrl(image) ?? image;
      fallback = current === image ? null : image;
      pageAllowed = false;
      continue;
    }
    if (!got.ok) {
      if (!fallback) return got;
      current = fallback;
      fallback = null;
      continue;
    }
    return processImage(got.body, currentWidth);
  }
  return { ok: false, reason: "too many redirects" };
}

/**
 * Turns a downloaded image into the label photo the app stores: proves it is
 * an image, stands a lying bottle up, trims the background, cuts the label
 * out of a whole-bottle photo, and re-encodes it without metadata.
 */
export async function processImage(body: Buffer, currentWidth: number | null = null): Promise<WebImage> {
  try {
    // Decoding proves it is really an image of an allowed kind; re-encoding
    // drops all metadata (EXIF), like photos taken in the app.
    const meta = await sharp(body, { limitInputPixels: 40_000_000 }).metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format ?? "")) return { ok: false, reason: "not a JPEG/PNG/WebP image" };
    const graphic = notAPhoto(meta.width ?? 0, meta.height ?? 0, await colorCount(body));
    if (graphic) return { ok: false, reason: graphic };
    // A shop photo of the whole bottle: trim the plain background, then
    // keep only the label (see labelWindow).
    const upright = await sharp(body, { limitInputPixels: 40_000_000 }).rotate().flatten({ background: "#ffffff" }).toBuffer({ resolveWithObject: true });
    const cut = (await sharp(upright.data).trim({ threshold: 20 }).toBuffer({ resolveWithObject: true }).catch(() => null)) ?? upright;
    // A bottle lying on its side (some shops show it so): stand it up, neck on top.
    const cutGrey = await sharp(cut.data).greyscale().raw().toBuffer({ resolveWithObject: true });
    // The trim took its background from the top-left pixel: the same one tells the bottle from the background.
    const bg = (await sharp(upright.data).extract({ left: 0, top: 0, width: 1, height: 1 }).greyscale().raw().toBuffer())[0];
    const turn = lyingTurn(cutGrey.data, cutGrey.info.width, cutGrey.info.height, bg);
    const trimmed = turn ? await sharp(cut.data).rotate(turn).toBuffer({ resolveWithObject: true }) : cut;
    const greyOf = (image: Buffer) => sharp(image).greyscale().raw().toBuffer({ resolveWithObject: true });
    const part = (image: Buffer, box: { left: number; top: number; width: number; height: number }) => sharp(image).extract(box).toBuffer({ resolveWithObject: true });
    // The bottle beside its gift box, or beside a close-up of its label: only the bottle.
    const grey = await greyOf(trimmed.data);
    const found = bottleBeside(grey.data, grey.info.width, grey.info.height, bg);
    const beside = found && !tooSmall(found.width, currentWidth) ? found : null;
    const alone = beside ? await part(trimmed.data, beside) : trimmed;
    // A shadow beside the bottle survives the trim: keep only the bottle's own columns.
    const aloneGrey = beside ? await greyOf(alone.data) : grey;
    const cols = bottleColumns(aloneGrey.data, alone.info.width, alone.info.height);
    const base = cols ? await part(alone.data, { ...cols, top: 0, height: alone.info.height }) : alone;
    const baseGrey = cols ? await greyOf(base.data) : aloneGrey;
    const colours = await sharp(base.data).removeAlpha().toColourspace("srgb").raw().toBuffer();
    const window = labelWindow(base.info.width, base.info.height, colours);
    const width = window ? window.width : base.info.width;
    const small = tooSmall(width, currentWidth);
    if (small) return { ok: false, reason: small };
    const webp = await (window ? sharp(base.data).extract(window) : sharp(base.data))
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    const original = await sharp(trimmed.data).resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    const x0 = (beside?.left ?? 0) + (cols?.left ?? 0) + (window?.left ?? 0);
    const y0 = (beside?.top ?? 0) + (window?.top ?? 0);
    const tw = trimmed.info.width, th = trimmed.info.height;
    const frame = {
      left: Math.round((x0 / tw) * 1000),
      top: Math.round((y0 / th) * 1000),
      right: Math.round(((x0 + (window?.width ?? base.info.width)) / tw) * 1000),
      bottom: Math.round(((y0 + (window?.height ?? base.info.height)) / th) * 1000),
    };
    return { ok: true, webp, width, original, frame, found: !!window && standsAlone(baseGrey.data, base.info.width, base.info.height) };
  } catch {
    return { ok: false, reason: "the file is not a readable image" };
  }
}

/** Sites whose terms forbid automatic downloads: their links are refused. */
function forbidsDownloads(url: URL): boolean {
  return url.hostname === "vivino.com" || url.hostname.endsWith(".vivino.com");
}

/** Distinct colours in a 64×64 copy, 16 levels per channel (see notAPhoto). */
async function colorCount(image: Buffer): Promise<number> {
  const raw = await sharp(image, { limitInputPixels: 40_000_000 }).flatten({ background: "#ffffff" }).resize(64, 64, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const seen = new Set<number>();
  for (let i = 0; i + 2 < raw.length; i += 3) seen.add(((raw[i] >> 4) << 8) | ((raw[i + 1] >> 4) << 4) | (raw[i + 2] >> 4));
  return seen.size;
}

/** The preview photo of the site's home page (its default one, often a logo), or null. */
async function siteImage(page: URL): Promise<string | null> {
  let current = new URL("/", page).toString();
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const checked = checkImageUrl(current);
    if (!checked.ok) return null;
    const got = await getOnce(checked.url, true);
    if ("redirect" in got) {
      current = got.redirect;
      continue;
    }
    return "page" in got ? (pageImage(got.page, checked.url.toString())?.url ?? null) : null;
  }
  return null;
}

/** A stored photo cut to the box an AI marked around its label, as a new WebP. */
export async function cropToBox(image: Buffer, box: LabelBox): Promise<WebImage> {
  try {
    const { width = 0, height = 0 } = await sharp(image).metadata();
    const rect = boxRect(width, height, box);
    if (!rect) return { ok: false, reason: "the box is too small or upside down (left < right, top < bottom, in 0–1000 of the photo)" };
    const small = tooSmall(rect.width);
    if (small) return { ok: false, reason: small };
    const webp = await sharp(image).extract(rect).webp({ quality: 82 }).toBuffer();
    // Where the cut sits in this image, so a cut of a cut still points into the original.
    const inner = {
      left: Math.round((rect.left / width) * 1000),
      top: Math.round((rect.top / height) * 1000),
      right: Math.round(((rect.left + rect.width) / width) * 1000),
      bottom: Math.round(((rect.top + rect.height) / height) * 1000),
    };
    return { ok: true, webp, width: rect.width, frame: inner };
  } catch {
    return { ok: false, reason: "the photo could not be read" };
  }
}

/**
 * A small JPEG of a stored label (base64) for an MCP reply, so the AI can
 * see the photo it saved or one already in the cellar, and the stored
 * photo's width (a small one looks blurry). Null if unreadable.
 */
export async function labelPreview(image: Buffer): Promise<{ jpeg: string; width: number } | null> {
  try {
    const { width = 0 } = await sharp(image).metadata();
    const jpeg = await sharp(image, { limitInputPixels: 40_000_000 }).resize({ width: 320, height: 320, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer();
    return { jpeg: jpeg.toString("base64"), width };
  } catch {
    return null;
  }
}

/** The image's size, read from its header only (JPEG, PNG; a cut-off file is fine); null if it cannot be read. */
export async function imageSize(image: Buffer): Promise<{ width: number; height: number } | null> {
  try {
    const { width, height } = await sharp(image).metadata();
    return width && height ? { width, height } : null;
  } catch {
    return null;
  }
}

/** The image's width in pixels, read from its header only; null if it is not an image. */
export async function imageWidth(image: Buffer): Promise<number | null> {
  try {
    const { width } = await sharp(image).metadata();
    return width ?? null;
  } catch {
    return null;
  }
}

/**
 * The fridge thumbnail, made on the server like makeThumb makes it in the
 * browser (144×192, the middle of the photo, WebP as a data: URL). The AI
 * saves it with the photo, so the fridge never shows a bottle without its
 * label while it waits for the home page to make one. Null if it fails.
 */
export async function serverThumb(image: Buffer): Promise<string | null> {
  const box = await fridgeBox(image);
  if (!box) return null;
  try {
    for (const quality of [80, 60, 40]) {
      const url = `data:image/webp;base64,${(await box.clone().webp({ quality }).toBuffer()).toString("base64")}`;
      if (url.length <= THUMB_MAX_CHARS) return url;
    }
  } catch {
    // a broken image: the home page tries again later
  }
  return null;
}

/** The fridge thumbnail as a JPEG (base64) for an MCP reply: what the user sees in the fridge, which may differ from the full photo. */
export async function fridgePreview(image: Buffer): Promise<string | null> {
  const box = await fridgeBox(image);
  return box ? box.jpeg({ quality: 75 }).toBuffer().then((b: Buffer) => b.toString("base64"), () => null) : null;
}

/**
 * The thumbnail, 144×192 and upright, as makeThumb draws it: the middle of
 * the photo (cover). Null if it is not an image.
 */
async function fridgeBox(image: Buffer): Promise<Sharp | null> {
  try {
    const box = sharp(await sharp(image).rotate().toBuffer()).resize(THUMB.width, THUMB.height, { fit: "cover" });
    await box.clone().metadata();
    return box;
  } catch {
    return null;
  }
}

/**
 * One option of a label photo for the AI to look at (compare_label_photos):
 * the photo as the bottle card shows it, and beside it the fridge thumbnail,
 * as one small JPEG (base64). Null if it cannot be drawn.
 */
export async function optionPreview(image: Buffer): Promise<string | null> {
  try {
    const H = 240;
    const card = await sharp(image).resize({ height: H, width: 360, fit: "inside" }).png().toBuffer({ resolveWithObject: true });
    const box = await fridgeBox(image);
    if (!box) return null;
    // One resize per sharp pipeline: draw the thumbnail first, then scale it.
    const fridge = await sharp(await box.png().toBuffer()).resize({ height: H }).png().toBuffer({ resolveWithObject: true });
    const gap = 12;
    const jpeg = await sharp({ create: { width: card.info.width + gap + fridge.info.width, height: H, channels: 3, background: "#ffffff" } })
      .composite([
        { input: card.data, left: 0, top: Math.round((H - card.info.height) / 2) },
        { input: fridge.data, left: card.info.width + gap, top: 0 },
      ])
      .jpeg({ quality: 70 })
      .toBuffer();
    return jpeg.toString("base64");
  } catch {
    return null;
  }
}


/**
 * The part of a stored photo its frame shows (the whole photo without one),
 * white where the frame reaches past the photo (sheetPad), as cropBlob draws it.
 */
export async function framedPart(image: Buffer, box: LabelBox | null): Promise<Buffer> {
  if (!box) return image;
  try {
    const { width = 0, height = 0 } = await sharp(image).metadata();
    const rect = frameRect(width, height, box);
    if (!rect) return image;
    const pad = {
      left: Math.max(0, -rect.left),
      top: Math.max(0, -rect.top),
      right: Math.max(0, rect.left + rect.width - width),
      bottom: Math.max(0, rect.top + rect.height - height),
    };
    // Two steps: sharp would cut before it adds the white in one pipeline.
    const padded = await sharp(image).extend({ ...pad, background: "#ffffff" }).toBuffer();
    return await sharp(padded).extract({ left: rect.left + pad.left, top: rect.top + pad.top, width: rect.width, height: rect.height }).webp({ quality: 85 }).toBuffer();
  } catch {
    return image;
  }
}
