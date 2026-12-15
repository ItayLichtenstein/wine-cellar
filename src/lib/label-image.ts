// Label photos: size math and storage paths (pure, tested), plus the
// browser-only re-encoding step.

export const LABEL_BUCKET = "labels";
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** Longest side after resizing: sharp on a phone, ~100–200 KB as WebP. */
export const MAX_SIDE = 1200;
/**
 * A label from the web narrower than this looks blurry on the bottle's card
 * (about 240 CSS px wide, so 720 real pixels on a phone): such photos are
 * refused, and the AI looks for a larger one.
 */
export const MIN_LABEL_WIDTH = 320;

/** A replacement narrower than MIN_LABEL_WIDTH still counts when it is at least this much wider than the current photo. */
export const BETTER_BY = 1.25;

/**
 * The narrowest label accepted for a wine with no photo yet. Wineries and
 * shops show the whole bottle, often in a small square: the winery's own
 * photo of a Castel Grand Vin (550px) has a 109px label, readable on the card
 * and in the fridge. At 200px that photo, and every other link a real user's
 * AI found, was refused and the wines got no photo at all (8 Dec 2026). A
 * photo is far better than none; a sharper one can replace it later.
 */
export const MIN_FIRST_LABEL_WIDTH = 100;

/**
 * Why a label of this width is refused, or null when it is good enough.
 * `current` is the width of the photo it replaces: a replacement must be
 * clearly sharper than that one (or MIN_LABEL_WIDTH wide).
 */
export function tooSmall(width: number, current: number | null = null): string | null {
  if (width >= MIN_LABEL_WIDTH) return null;
  if (current === null && width >= MIN_FIRST_LABEL_WIDTH) return null;
  if (current !== null && width >= current * BETTER_BY) return null;
  const need = current === null ? MIN_FIRST_LABEL_WIDTH : Math.min(MIN_LABEL_WIDTH, Math.ceil(current * BETTER_BY));
  // Not "smaller than the current photo": Gemini read that as "every photo on
  // the web is smaller than yours" and told the user to stop (4 Dec 2026).
  return `the photo is too small: this link is a small copy, the label in it is only ${width}px wide and at least ${need}px is needed. A small copy does not mean there is no larger one: look for a larger photo of the same bottle (the shop's full-size or zoom image, another shop, or the winery's own site)`;
}

/**
 * Why an image is not a label photo, or null when it may be one. A wide
 * banner (a logo, a header) or a flat graphic with few colours (a site's
 * icon) is never a photo of a bottle. `colors`: distinct colours in a
 * 64×64 copy, 16 levels per channel (a photo has well over 100).
 */
export function notAPhoto(width: number, height: number, colors: number): string | null {
  if (width > height * 1.6) return "the image is a wide banner (a logo or a page header), not a photo of the label";
  if (colors < 24) return "the image is a flat graphic (a logo or an icon), not a photo of the label";
  return null;
}

/** A box around the label, in thousandths of the image's width and height (0–1000), as AIs give one. */
export type LabelBox = { left: number; top: number; right: number; bottom: number };

/**
 * The pixels to cut for a box an AI marked on a (width × height) image,
 * with a small margin (the AI's box is approximate), kept inside the image.
 * Null when the box is upside down or too small to be a label.
 */
export function boxRect(width: number, height: number, box: LabelBox, margin = 0.03): { left: number; top: number; width: number; height: number } | null {
  const x0 = Math.min(box.left, box.right) / 1000, x1 = Math.max(box.left, box.right) / 1000;
  const y0 = Math.min(box.top, box.bottom) / 1000, y1 = Math.max(box.top, box.bottom) / 1000;
  if (x1 - x0 < 0.05 || y1 - y0 < 0.05) return null;
  const left = Math.max(0, Math.round((x0 - margin) * width));
  const top = Math.max(0, Math.round((y0 - margin) * height));
  const right = Math.min(width, Math.round((x1 + margin) * width));
  const bottom = Math.min(height, Math.round((y1 + margin) * height));
  return { left, top, width: right - left, height: bottom - top };
}

/** The fridge thumbnail: portrait like a label, 3× the phone slot so the label is readable. WebP, or JPEG on Safari. */
export const THUMB = { width: 144, height: 192 } as const;
/** The database refuses longer thumbnails (wines_label_thumb_check). */
export const THUMB_MAX_CHARS = 40000;

/**
 * The part of a (width × height) image that fills a (w × h) box without
 * stretching: the middle, cut on the sides that are too long ("cover").
 */
export function coverCrop(width: number, height: number, w: number, h: number): { sx: number; sy: number; sw: number; sh: number } {
  const scale = Math.min(width / w, height / h);
  const sw = Math.round(w * scale);
  const sh = Math.round(h * scale);
  return { sx: Math.round((width - sw) / 2), sy: Math.round((height - sh) / 2), sw, sh };
}

/** Scales (width, height) down so the longer side is at most `max`; never up. */
export function fitSize(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/**
 * Where a wine's photo lives: inside the cellar's own folder (RLS checks
 * the first folder), with a timestamp so a new photo never hits a cached old one.
 */
export function labelPath(cellarId: string, wineId: string, now = Date.now(), type = "image/webp"): string {
  return `${cellarId}/${wineId}-${now}.${type === "image/jpeg" ? "jpg" : "webp"}`;
}

/**
 * Re-encodes a photo in the browser: resize + WebP. Drawing to a canvas
 * keeps only the pixels, so EXIF metadata (GPS location of the home,
 * camera details) is dropped. Also normalises odd formats into one.
 */
export async function reencode(file: File): Promise<Blob> {
  if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) throw new Error("type");
  // imageOrientation: apply the EXIF rotation before the metadata is dropped.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = fitSize(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return encode(canvas, 0.82);
}

/**
 * WebP when the browser can write it, JPEG otherwise. Safari (iPhone and Mac)
 * reads WebP but cannot write it from a canvas: asked for WebP it quietly
 * returns a PNG, many times bigger (over the bucket's 1MB limit) and refused
 * by the label_thumb check.
 */
function blobOf(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode"))), type, quality),
  );
}
async function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const webp = await blobOf(canvas, "image/webp", quality);
  return webp.type === "image/webp" ? webp : blobOf(canvas, "image/jpeg", quality);
}

/**
 * A ~10KB WebP thumbnail as a data: URL, kept on the wine row (label_thumb)
 * so the fridge shows every label without loading the full photos.
 */
export async function makeThumb(image: Blob): Promise<string> {
  const bitmap = await createImageBitmap(image, { imageOrientation: "from-image" });
  const canvas = document.createElement("canvas");
  canvas.width = THUMB.width;
  canvas.height = THUMB.height;
  const ctx = canvas.getContext("2d")!;
  const { sx, sy, sw, sh } = coverCrop(bitmap.width, bitmap.height, THUMB.width, THUMB.height);
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, THUMB.width, THUMB.height);
  bitmap.close();
  const webp = canvas.toDataURL("image/webp", 0.8);
  if (webp.startsWith("data:image/webp") && webp.length <= THUMB_MAX_CHARS) return webp;
  // Safari (see encode()), or a very busy photo: JPEG, smaller if needed.
  const jpeg = canvas.toDataURL("image/jpeg", 0.8);
  return jpeg.length <= THUMB_MAX_CHARS ? jpeg : canvas.toDataURL("image/jpeg", 0.6);
}

/**
 * Where the label is in a product photo of a whole bottle (pure, tested).
 * Shops show the full bottle, tall and narrow, with the label on its lower
 * body; the fridge thumbnail (3:4, cut from the middle) would show the neck.
 * For a tall photo (after trimming the background) this is a window across
 * the bottle's width, centred on the label when `pixels` shows where it is
 * (see labelBand), else at 68% of its height. It is 3:4, or taller when the
 * label is: a tall label (Tignanello) used to lose its name at the top.
 * Otherwise null: the photo is already of the label.
 */
export function labelWindow(width: number, height: number, pixels?: Uint8Array): { left: number; top: number; width: number; height: number } | null {
  if (width <= 0 || height / width < 1.8) return null;
  const band = pixels ? labelBand(pixels, width, height) : null;
  // The whole label and a little margin above and below it.
  const h = Math.min(height, Math.max(Math.round((width * 4) / 3), Math.round(band ? band.length * 1.1 : 0)));
  const centre = band ? band.start + band.length / 2 : height * 0.68;
  const top = Math.max(0, Math.min(height - h, Math.round(centre - h / 2)));
  return { left: 0, top, width, height: h };
}

/** The middle of the label's rows (see labelBand), or null. */
export function labelCentre(pixels: Uint8Array, width: number, height: number): number | null {
  const band = labelBand(pixels, width, height);
  return band ? band.start + band.length / 2 : null;
}

/**
 * The rows the label fills in a photo of a whole bottle: those where most of
 * the bottle's width is unlike its glass. The glass's colour is taken from
 * the shoulders (25%–45% of the height). By colour, not by brightness: a
 * purple square on a cream label used to split it, and a cream label on pale
 * green glass was not seen at all. `pixels`: one byte per pixel and channel
 * (grey or RGB). Null when no such band stands out (a label as dark as the
 * glass, or a clear bottle): the caller guesses instead.
 */
export function labelBand(pixels: Uint8Array, width: number, height: number): { start: number; length: number } | null {
  const channels = Math.round(pixels.length / (width * height));
  const at = (x: number, y: number, c: number) => pixels[(y * width + x) * channels + c];
  // Every few pixels are enough in a large photo.
  const stepX = Math.max(1, Math.floor(width / 200)), stepY = Math.max(1, Math.floor(height / 800));
  // The glass: in each channel, a darkish value (30%) over the shoulders' middle half, so a white
  // medal or vintage sticker there is not taken for it.
  const glass = Array.from({ length: channels }, (_, c) => {
    const seen: number[] = [];
    for (let y = Math.floor(height * 0.25); y < height * 0.45; y += stepY) for (let x = Math.floor(width * 0.25); x < width * 0.75; x += stepX) seen.push(at(x, y, c));
    return seen.sort((a, b) => a - b)[Math.floor(seen.length * 0.3)] ?? 255;
  });
  // The glass's edges reflect light, so the outer tenths do not count.
  const x0 = Math.floor(width * 0.1);
  const x1 = Math.max(x0 + 1, Math.ceil(width * 0.9));
  const find = (apart: number) => {
    const onLabel = (y: number) => {
      let n = 0;
      for (let x = x0; x < x1; x += stepX) if (glass.some((g, c) => Math.abs(at(x, y, c) - g) > apart)) n++;
      return n * stepX > (x1 - x0) * 0.5;
    };
    let best = { start: 0, length: 0 };
    let start = -1;
    let gap = 0;
    const maxGap = Math.max(1, Math.round(height * 0.02)); // a dark line printed across the label
    for (let y = Math.floor(height * 0.35); y <= height; y++) {
      if (y < height && onLabel(y)) {
        if (start < 0) start = y;
        gap = 0;
        continue;
      }
      if (start < 0) continue;
      if (++gap <= maxGap && y < height) continue;
      const length = y - gap + 1 - start;
      if (length > best.length) best = { start, length };
      start = -1;
      gap = 0;
    }
    return best.length >= height * 0.08 ? best : null;
  };
  // A label reaches neither the foot of the bottle nor the shoulders where the
  // search starts: such a band took pale, uneven glass for label, so look more strictly.
  const tooFar = (b: { start: number; length: number }) => b.start + b.length >= height * 0.985 || b.start <= height * 0.355;
  const band = find(50);
  if (!band || !tooFar(band)) return band;
  for (const apart of [75, 100, 125]) {
    const stricter = find(apart);
    if (stricter && !tooFar(stricter)) return stricter;
  }
  return band;
}

/**
 * The bottle's own part of a photo that shows it beside something else on a
 * plain background: its gift box, a close-up of the label (pure, tested).
 * Things count as apart when empty columns separate them. A bottle is at
 * least twice as tall as wide, with a top (the neck) much thinner than its
 * body. `grey`: one byte per pixel, trimmed of its background; `bg`: the
 * background's grey. Null = one thing only, or none of them is a bottle.
 */
export function bottleBeside(grey: Uint8Array, width: number, height: number, bg = 255): { left: number; top: number; width: number; height: number } | null {
  const thing = (x: number, y: number) => Math.abs(grey[y * width + x] - bg) > 40;
  const filled = Array.from({ length: width }, (_, x) => {
    let n = 0;
    for (let y = 0; y < height; y++) if (thing(x, y)) n++;
    return n > height * 0.02;
  });
  const runs: { left: number; right: number }[] = [];
  for (let x = 0; x < width; x++) {
    if (!filled[x]) continue;
    if (x > 0 && filled[x - 1]) runs[runs.length - 1].right = x;
    else runs.push({ left: x, right: x });
  }
  const wide = runs.filter((r) => r.right - r.left + 1 >= width * 0.1);
  if (wide.length < 2) return null;
  for (const { left, right } of wide) {
    const w = right - left + 1;
    /** How wide the thing is in this row, edge to edge (a white label inside still counts). */
    const across = (y: number) => {
      let first = left, last = right;
      // Three pixels in a row: a lone one is the photo's compression noise.
      while (first <= right && !(thing(first, y) && thing(first + 1, y) && thing(first + 2, y))) first++;
      while (last > first && !(thing(last, y) && thing(last - 1, y) && thing(last - 2, y))) last--;
      return first > right ? 0 : last - first + 1;
    };
    let top = 0, bottom = height - 1;
    while (top < bottom && across(top) < w * 0.05) top++;
    while (bottom > top && across(bottom) < w * 0.05) bottom--;
    const h = bottom - top + 1;
    if (h < w * 2) continue;
    const mean = (a: number, b: number) => {
      let sum = 0, n = 0;
      for (let y = top + Math.floor(h * a); y < top + h * b; y++, n++) sum += across(y);
      return sum / Math.max(1, n);
    };
    if (mean(0.03, 0.15) < mean(0.6, 0.9) * 0.6) return { left, top, width: w, height: h };
  }
  return null;
}

/**
 * How to turn a photo of a bottle lying on its side so it stands, neck up
 * (degrees clockwise, for sharp's rotate), or null when it is not one.
 * `grey`: the photo trimmed of its plain background, one byte per pixel. A
 * lying bottle is much wider than tall, and the neck end is far thinner than
 * the body; a wide label photo has no thin end, so it is left as it is.
 * `bg`: the background's grey before the trim (the trimmed photo's corners
 * may be the bottle itself).
 */
export function lyingTurn(grey: Uint8Array, width: number, height: number, bg = 255): 90 | 270 | null {
  if (width < 20 || height < 10 || width < height * 1.8) return null;
  // How much of each column's height the bottle spans: from its first to its
  // last pixel unlike the background (a white label inside still counts).
  const fill = Array.from({ length: width }, (_, x) => {
    let first = -1, last = -1;
    for (let y = 0; y < height; y++) {
      if (Math.abs(grey[y * width + x] - bg) <= 40) continue;
      if (first < 0) first = y;
      last = y;
    }
    return first < 0 ? 0 : (last - first + 1) / height;
  });
  const mean = (a: number, b: number) => {
    const part = fill.slice(Math.floor(a * width), Math.max(Math.floor(a * width) + 1, Math.floor(b * width)));
    return part.reduce((s, v) => s + v, 0) / part.length;
  };
  const left = mean(0.02, 0.15);
  const right = mean(0.85, 0.98);
  const body = mean(0.3, 0.7);
  if (body < 0.5) return null;
  if (right < body * 0.6 && left > body * 0.8) return 270; // neck on the right: turn it up
  if (left < body * 0.6 && right > body * 0.8) return 90; // neck on the left
  return null;
}

/**
 * The columns the bottle itself fills, in a shop photo already trimmed of
 * its plain background: a column counts when what is unlike the background
 * spans a good part of its height, from its first such pixel to its last (a
 * white label in between still counts, so a label that reaches the glass's
 * edge keeps its first and last letters). A soft shadow beside the bottle's
 * foot (common in shop photos) spans only a little height, so it is cut off
 * and the bottle stays centered. `grey` is one byte per pixel; null = keep all.
 */
export function bottleColumns(grey: Uint8Array, width: number, height: number): { left: number; width: number } | null {
  if (width < 10 || height < 10) return null;
  const bg = (grey[0] + grey[width - 1]) / 2; // the top corners, beside the neck
  const isContent = (x: number) => {
    let n = 0, first = -1, last = -1;
    for (let y = 0; y < height; y++) {
      if (Math.abs(grey[y * width + x] - bg) <= 40) continue;
      n++;
      if (first < 0) first = y;
      last = y;
    }
    // A few pixels far apart are noise, not a bottle.
    return n >= height * 0.08 && last - first + 1 >= height * 0.35;
  };
  let left = 0;
  while (left < width && !isContent(left)) left++;
  let right = width - 1;
  while (right > left && !isContent(right)) right--;
  const w = right - left + 1;
  // Nothing clear found (a pale bottle on white), or nothing to cut: keep it as is.
  if (left >= width || w < width * 0.15 || w > width * 0.95) return null;
  return { left, width: w };
}

/**
 * Whether a tall photo is of one bottle on a plain background: the corners
 * beside its neck are even. A phone photo in a shop is as tall as a bottle
 * too, but shelves and other bottles fill its corners.
 */
export function standsAlone(grey: Uint8Array, width: number, height: number): boolean {
  const w = Math.max(1, Math.round(width * 0.15));
  const h = Math.max(1, Math.round(height * 0.1));
  const spread = (x0: number) => {
    let sum = 0, squares = 0;
    for (let y = 0; y < h; y++) for (let x = x0; x < x0 + w; x++) {
      const v = grey[y * width + x];
      sum += v;
      squares += v * v;
    }
    const n = w * h;
    return Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2));
  };
  return spread(0) < 20 && spread(width - w) < 20;
}

/** Which part of the crop frame the user drags: a corner, or the whole frame. */
export type FrameGrip = "move" | "tl" | "tr" | "bl" | "br";

/** The smallest crop frame, in thousandths of the photo (a label is never smaller). */
const MIN_FRAME = 80;

/**
 * How far a frame may ever reach past the photo's edges, in thousandths of
 * the photo (one whole photo on each side). Outside the photo the cut is white.
 */
const LO = -1000, HI = 2000;

/**
 * The white margin "Edit the photo" shows around a (width × height) photo,
 * in thousandths of the photo on each side: wide enough that a tall label
 * framed whole, with white at its sides, has the fridge thumbnail's shape
 * (3:4), and the same for a wide label above and below; at least 10%.
 */
export function sheetPad(width: number, height: number): { x: number; y: number } {
  const pad = (need: number) => Math.min(-LO, Math.max(100, Math.round(((need - 1) / 2) * 1000) + 50));
  const portrait = THUMB.width / THUMB.height;
  return width > 0 && height > 0 ? { x: pad((portrait * height) / width), y: pad(width / (portrait * height)) } : { x: 100, y: 100 };
}

/**
 * The crop frame after the user drags one grip by dx, dy (thousandths of the
 * photo): kept inside the photo and the white margin `pad` around it
 * (sheetPad; none by default), never smaller than MIN_FRAME.
 */
export function moveFrame(box: LabelBox, grip: FrameGrip, dx: number, dy: number, pad = { x: 0, y: 0 }): LabelBox {
  const LO = { x: -pad.x, y: -pad.y }, HI = { x: 1000 + pad.x, y: 1000 + pad.y };
  if (grip === "move") {
    const x = Math.min(HI.x - box.right, Math.max(LO.x - box.left, dx));
    const y = Math.min(HI.y - box.bottom, Math.max(LO.y - box.top, dy));
    return { left: box.left + x, right: box.right + x, top: box.top + y, bottom: box.bottom + y };
  }
  const next = { ...box };
  if (grip === "tl" || grip === "bl") next.left = Math.min(box.right - MIN_FRAME, Math.max(LO.x, box.left + dx));
  if (grip === "tr" || grip === "br") next.right = Math.max(box.left + MIN_FRAME, Math.min(HI.x, box.right + dx));
  if (grip === "tl" || grip === "tr") next.top = Math.min(box.bottom - MIN_FRAME, Math.max(LO.y, box.top + dy));
  if (grip === "bl" || grip === "br") next.bottom = Math.max(box.top + MIN_FRAME, Math.min(HI.y, box.bottom + dy));
  return next;
}

/**
 * The pixels a frame covers in a (width × height) photo. Unlike boxRect it
 * is not kept inside the photo: a frame may reach into the white margin
 * (sheetPad), so left/top can be negative. Null when the frame is upside down.
 */
export function frameRect(width: number, height: number, box: LabelBox): { left: number; top: number; width: number; height: number } | null {
  if (box.right <= box.left || box.bottom <= box.top) return null;
  const left = Math.round((box.left / 1000) * width), top = Math.round((box.top / 1000) * height);
  const w = Math.round((box.right / 1000) * width) - left, h = Math.round((box.bottom / 1000) * height) - top;
  return w > 0 && h > 0 ? { left, top, width: w, height: h } : null;
}

/** The part of a photo inside the frame (white outside the photo), as a new WebP (JPEG on Safari). Browser only. */
export async function cropBlob(image: Blob, box: LabelBox): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  const rect = frameRect(bitmap.width, bitmap.height, box);
  if (!rect) throw new Error("frame");
  const { width, height } = fitSize(rect.width, rect.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  // The whole photo, scaled and shifted so the frame fills the canvas.
  const scale = width / rect.width;
  ctx.drawImage(bitmap, -rect.left * scale, -rect.top * scale, bitmap.width * scale, bitmap.height * scale);
  bitmap.close();
  return encode(canvas, 0.85);
}

/**
 * A label photo is stored whole, once; the frame says which part of it to
 * show (the label), so "Edit the photo" only moves the frame and a cut that
 * took too much away can grow back. The frame lives in the photo's name:
 *   <stem>-f<l>-<t>-<r>-<b>.<ext>   (thousandths; no tag = show it all)
 * A value may be below 0 or above 1000 (a frame reaching into the white
 * margin, sheetPad): -f-540-0-1540-1000 is a tall label with white sides.
 */
const FRAME_TAG = /-f(-?\d{1,4})-(-?\d{1,4})-(-?\d{1,4})-(-?\d{1,4})$/;

/** The tag that records the frame in a photo's name. */
export function frameTag(box: LabelBox): string {
  const n = (v: number) => Math.min(HI, Math.max(LO, Math.round(v)));
  return `-f${n(box.left)}-${n(box.top)}-${n(box.right)}-${n(box.bottom)}`;
}

/** The frame to show, from the photo's name; null shows the whole photo. */
export function frameOf(path: string | null | undefined): LabelBox | null {
  if (!path) return null;
  const m = FRAME_TAG.exec(path.replace(/\.[a-z0-9]+$/i, ""));
  if (!m) return null;
  const [left, top, right, bottom] = m.slice(1).map(Number);
  return right > left && bottom > top && left >= LO && top >= LO && right <= HI && bottom <= HI ? { left, top, right, bottom } : null;
}

/** The same photo under a name with another frame (the file is copied, not cut). */
export function framedPath(path: string, box: LabelBox): string {
  const ext = /\.[a-z0-9]+$/i.exec(path)?.[0] ?? "";
  return `${path.slice(0, path.length - ext.length).replace(FRAME_TAG, "")}${frameTag(box)}${ext}`;
}

/** A box inside a cut (thousandths of the cut) as a box in the original the cut came from. */
export function composeFrame(outer: LabelBox, inner: LabelBox): LabelBox {
  const w = outer.right - outer.left, h = outer.bottom - outer.top;
  return {
    left: Math.round(outer.left + (inner.left / 1000) * w),
    top: Math.round(outer.top + (inner.top / 1000) * h),
    right: Math.round(outer.left + (inner.right / 1000) * w),
    bottom: Math.round(outer.top + (inner.bottom / 1000) * h),
  };
}
