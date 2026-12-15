// Label photos an AI found on the web (ADR 0013): shared by suggest_bottles
// (new bottles) and set_label_photo (wines already in the cellar). The AI
// gives a link and says how well the photo matches; the server fetches it
// safely and keeps the link and the match on the file (storage metadata),
// so the nightly backup can skip it and fetch it again.

import { z } from "zod";
import type { Db } from "../fridges";
import { wineWords } from "../page-image";
import { LABEL_BUCKET, MIN_LABEL_WIDTH, boxRect, frameOf, frameTag, tooSmall } from "../label-image";
import { webpSize } from "../image-header";
import { cropToBox, fetchLabelImage, framedPart, fridgePreview, imageSize as sharpSize, imageWidth, labelPreview, optionPreview, serverThumb, type WebImage } from "../web-image";
import type { LabelBox } from "../label-image";

/** The wine a photo is for. */
export type WineName = { winery: string; name: string };

export const IMAGE_MATCHES = ["exact", "other_vintage", "similar"] as const;
export type ImageMatch = (typeof IMAGE_MATCHES)[number];

export const imageMatchSchema = z
  .string()
  .optional()
  .describe(
    "How well the photo at image_url matches, one of exact, other_vintage, similar: exact = this wine and vintage; other_vintage = the same wine, another vintage; similar = this winery's same wine, but not sure the label looks the same. A photo of a different wine would mislead the user, so it is better to leave that one without a photo. Be honest: the reply tells you what to say to the user.",
  );

/** Where the user can see every wine without a photo, and replace a web photo with their own. */
export const labelsPage = (siteUrl: string) => `${siteUrl}/labels`;

/** A label as the AI sees it: who it belongs to and a small JPEG (base64). */
export type ShownLabel = { who: string; jpeg: string };

export type SavedLabel = { ok: true; path: string; found?: boolean; width: number; thumb: string | null; preview: { jpeg: string; width: number } | null; fridge: string | null } | { ok: false; reason: string };

/**
 * Fetches the photo from the link and stores it in the cellar's folder as
 * `web-<uuid>.webp`. `currentWidth`: the photo it replaces, so a smaller
 * photo that is still sharper than that one is accepted (see tooSmall).
 */
export async function saveWebLabel(db: Db, cellarId: string, wine: WineName, link: string, match: ImageMatch, currentWidth: number | null = null): Promise<SavedLabel> {
  return storeLabel(db, cellarId, await fetchLabelImage(link, currentWidth, wineWords(wine.winery, wine.name)), link, match);
}

export type TriedLinks = { link: string; img: WebImage & { ok: true } } | null;

/**
 * The photo to save out of a wine's links, in order: the first one where the
 * label was found on the bottle. A photo kept whole (a scene, a gift box) is
 * used only when no other link is better: the first link that worked used to
 * win, so a bottle on a garden table beat a clean shop photo (15 Dec 2026).
 */
export async function bestLink(
  links: string[],
  fetchOne: (link: string) => Promise<WebImage>,
  outOfTime: () => boolean = () => false,
): Promise<{ best: TriedLinks; failed: { link: string; reason: string }[] }> {
  const failed: { link: string; reason: string }[] = [];
  let whole: TriedLinks = null;
  for (const link of links) {
    const img = await fetchOne(link);
    if (!img.ok) failed.push({ link, reason: img.reason });
    else if (img.found) return { best: { link, img }, failed };
    else whole ??= { link, img };
    if (outOfTime()) break;
  }
  return { best: whole, failed };
}

/**
 * Cuts the wine's current web photo (one an AI found) to the box the AI
 * marked on it, and stores the cut as a new file. The user's own photos are
 * never cut. The caller puts it on the wine (and logs it for undo).
 */
export async function cropWebLabel(db: Db, cellarId: string, wine: WineName, current: string | null, link: string, match: ImageMatch, box: LabelBox): Promise<SavedLabel> {
  if (labelKind(current) !== "web") return { ok: false, reason: "only a photo an AI found on the web can be cropped (save one with set_label_photo first)" };
  const shown = await storedLabel(db, current!);
  if (!shown) return { ok: false, reason: "storage error" };
  return storeLabel(db, cellarId, await cropToBox(shown, box), link, match);
}

/** Stores a fetched or cropped photo in the cellar's folder, with its previews. */
export async function storeLabel(db: Db, cellarId: string, img: WebImage, link: string, match: ImageMatch): Promise<SavedLabel> {
  if (!img.ok) return { ok: false, reason: img.reason };
  // "web-": the nightly backup skips it; the source link (metadata) can fetch it again.
  const id = crypto.randomUUID();
  // The whole photo, once, named with the frame the app shows (the label):
  // "Edit the photo" then only moves the frame, and a cut can grow back.
  // Where storage does not take that name yet, the cut photo as before.
  if (img.original && img.frame) {
    const framed = `${cellarId}/web-${id}${frameTag(img.frame)}.webp`;
    const { error: wholeError } = await db.storage.from(LABEL_BUCKET).upload(framed, img.original, { contentType: "image/webp", metadata: { source: link, match } });
    if (!wholeError) {
      const [thumb, preview, fridge] = await Promise.all([serverThumb(img.webp), labelPreview(img.webp), fridgePreview(img.webp)]);
      return { ok: true, path: framed, found: img.found, width: img.width, thumb, preview, fridge };
    }
  }
  const path = `${cellarId}/web-${id}.webp`;
  const { error } = await db.storage.from(LABEL_BUCKET).upload(path, img.webp, { contentType: "image/webp", metadata: { source: link, match } });
  if (error) return { ok: false, reason: "storage error" };
  const [thumb, preview, fridge] = await Promise.all([serverThumb(img.webp), labelPreview(img.webp), fridgePreview(img.webp)]);
  return { ok: true, path, found: img.found, width: img.width, thumb, preview, fridge };
}

/** A stored label photo as the app shows it: only the part its frame shows. */
async function storedLabel(db: Db, path: string): Promise<Buffer | null> {
  const { data } = await db.storage.from(LABEL_BUCKET).download(path);
  return data ? framedPart(Buffer.from(await data.arrayBuffer()), frameOf(path)) : null;
}

/**
 * The width of a stored label photo as the app shows it (its frame), or null
 * if there is none or it cannot be read. Reads only the file's first bytes
 * (the size is in its header), not the whole photo: each replacement used to
 * download the current photo just to measure it. Falls back to the download.
 */
export async function storedLabelWidth(db: Db, path: string | null): Promise<number | null> {
  if (!path) return null;
  const size = await storedSize(db, path);
  if (size) {
    const frame = frameOf(path);
    // Only the photo inside the frame: white margins (sheetPad) are not sharpness.
    const rect = frame ? boxRect(size.width, size.height, frame, 0) : null;
    return rect ? rect.width : size.width;
  }
  const shown = await storedLabel(db, path);
  return shown ? imageWidth(shown) : null;
}

/** A stored photo's size from the first 32KB of its file (a Range request), or null. */
async function storedSize(db: Db, path: string): Promise<{ width: number; height: number } | null> {
  try {
    const { data } = await db.storage.from(LABEL_BUCKET).createSignedUrl(path, 60);
    if (!data?.signedUrl) return null;
    const res = await fetch(data.signedUrl, { headers: { range: "bytes=0-32767" } });
    if (!res.ok || !res.body) return null;
    // Read at most 32KB even if the server ignores the range.
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    let got = 0;
    while (got < 32768) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
    }
    await reader.cancel().catch(() => {});
    const head = Buffer.concat(parts);
    return webpSize(head) ?? (await sharpSize(head));
  } catch {
    return null;
  }
}


/** True when a photo was refused only because it is not sharper than the current one. */
export const refusedAsSmall = (reason: string) => reason.startsWith("the photo is too small");

/** The match the AI gave, or "exact" when it gave none or a word we do not know. */
export function matchFrom(value: string | undefined): ImageMatch {
  return IMAGE_MATCHES.find((m) => m === value) ?? "exact";
}

/**
 * The vintage a product page names in its address
 * (".../margalit-cabernet-sauvignon-2014-750ml" → 2014), or null. Only the
 * last part of a page's address: an image file's often holds an upload date.
 */
export function linkYear(link: string): number | null {
  try {
    const last = decodeURIComponent(new URL(link).pathname).split("/").filter(Boolean).at(-1) ?? "";
    if (/\.(?:jpe?g|png|webp)$/i.test(last)) return null;
    const years = [...new Set(last.match(/(?<!\d)(?:19[5-9]\d|20[0-4]\d)(?!\d)/g) ?? [])];
    return years.length === 1 ? Number(years[0]) : null;
  } catch {
    return null;
  }
}

/**
 * What the photo really is, checked against the vintages in the cellar: the
 * AI called a photo "exact" although its page, or the label on it, was of
 * another year (a 2005 label on a 2016, 15 Dec 2026). `labelYear`: the year
 * the AI read on the label; the page's own year counts when it read none.
 */
export function checkedMatch(said: ImageMatch, link: string, labelYear: number | null | undefined, vintages: (number | null)[]): { match: ImageMatch; year: number | null } {
  const year = labelYear ?? linkYear(link);
  const years = vintages.filter((y) => y !== null);
  if (year === null || years.length === 0 || years.includes(year)) return { match: said, year: null };
  return { match: said === "similar" ? "similar" : "other_vintage", year };
}

export const labelYearSchema = z
  .number()
  .int()
  .optional()
  .describe("The vintage printed on the label in the photo, as you read it there (not the wine's own); leave out if you cannot read it");

/** Said when the server could not tell where the label is: the photo is a close-up of it, or a whole scene. */
export const notFoundNote = (who: string) =>
  `${who}: CHECK THIS ONE – the app could not find the label in this photo by itself, so it shows the photo whole. If you see more than the front label (a whole bottle, a box, a hand, a shelf, a table, two bottles), fix it now, before you answer: set_label_photo again with the same image_url and label_box around the front label, or with a link to a plain shop photo of the bottle alone (usually the better way). If that does not help either, keep the photo: the user can crop it on the site.`;

/** A label box as the AI sent it, kept within 0–1000; null when a side is missing or it is empty. */
export function boxFrom(box: Partial<Record<"left" | "top" | "right" | "bottom", number>> | undefined) {
  if (!box) return null;
  const sides = [box.left, box.top, box.right, box.bottom];
  if (sides.some((n) => typeof n !== "number" || !Number.isFinite(n))) return null;
  const [left, top, right, bottom] = sides.map((n) => Math.min(1000, Math.max(0, n as number)));
  return right > left && bottom > top ? { left, top, right, bottom } : null;
}

/** What to add when a saved photo is sharper than before but still under MIN_LABEL_WIDTH. */
export function stillSmallNote(width: number, before: number | null): string {
  if (width >= MIN_LABEL_WIDTH) return "";
  return ` Sharper than before${before ? ` (${before}px → ${width}px)` : ""}, but still under ${MIN_LABEL_WIDTH}px: if you come across a larger photo of it, replace it again.`;
}

/** Each wine's current label photo, small, for wine_details (at most `max`, skipping wines without one). */
export async function loadLabels(db: Db, wines: { winery: string; name: string; label_image_path: string | null }[], max = 6): Promise<ShownLabel[]> {
  const withPhoto = wines.filter((w) => w.label_image_path).slice(0, max);
  const shown = await Promise.all(
    withPhoto.map(async (w) => {
      const shownPhoto = await storedLabel(db, w.label_image_path!);
      const preview = shownPhoto ? await labelPreview(shownPhoto) : null;
      if (!preview) return null;
      // The user's own photos are full size; a small one is a web photo saved before MIN_LABEL_WIDTH.
      const small = preview.width < MIN_LABEL_WIDTH ? ` – only ${preview.width}px wide, blurry on the card: replace it with a larger photo` : "";
      return { who: `${w.winery} – ${w.name}${small}`, jpeg: preview.jpeg };
    }),
  );
  return shown.filter((s) => s !== null);
}

/**
 * The tool reply with the label photos after its text, so the AI sees what
 * the user will see (MCP image content). `intro` says what to look for.
 */
export function withLabels<R extends { content: { type: "text"; text: string }[]; isError?: boolean }>(reply: R, shown: ShownLabel[], intro: string) {
  if (shown.length === 0) return reply;
  return {
    ...reply,
    content: [
      ...reply.content,
      { type: "text" as const, text: intro },
      ...shown.flatMap((s) => [
        { type: "text" as const, text: s.who },
        { type: "image" as const, data: s.jpeg, mimeType: "image/jpeg" },
      ]),
    ],
  };
}

/** The saved photo and its fridge thumbnail, for the AI to check both. */
export function savedLabels(who: string, saved: { preview: { jpeg: string } | null; fridge: string | null }): ShownLabel[] {
  return [
    ...(saved.preview ? [{ who: `${who} – the photo (bottle card)`, jpeg: saved.preview.jpeg }] : []),
    ...(saved.fridge ? [{ who: `${who} – in the fridge (the middle of the photo)`, jpeg: saved.fridge }] : []),
  ];
}

const WRONG_PHOTO =
  "another wine; a logo or brand mark instead of the label; a person, a hand, a phone, a glass or a whole scene; only the neck, capsule or back label; a label cut off, sideways or crooked; a tiny blurry image. " +
  "Check the fridge view too: it shows only the middle of the photo, so a small bottle on a large background or a whole-bottle photo can show no label there. " +
  "Read the winery and the wine's name on the label: if you cannot read them, or they are not this wine's, it is wrong. A bare bottle without a label is wrong too.";

/** Wineries change their labels: an old design is a wrong photo even when the name is right. */
export const SAME_DESIGN =
  "Wineries redesign their labels: prefer the option closest to the user's vintage, and when the user sent a photo of the bottle in this chat, the label must have the same design as on it; an old design with the right name is not a match.";

/** What the AI checks in a label it just saved. */
export const CHECK_SAVED =
  "Below is each label photo you saved, as the app now shows it: the photo, then how it looks in the fridge. Look at each one now, before you tell the user anything: read the winery and the wine's name on the label, and check the fridge view. If one shows any of these, call set_label_photo again for that wine with another link and current_is_wrong: true (a close photo of the front label works best): " + WRONG_PHOTO +
  " When the right label is in the photo but small (a whole bottle, a wide background), crop it instead: set_label_photo with the same image_url and label_box around the front label. " + SAME_DESIGN;

/** The same for drafts, which set_label_photo cannot reach yet. */
export const CHECK_DRAFT =
  "Below is each label photo you saved with the drafts, as the app will show it: the photo, then how it looks in the fridge. Say so if one shows: " + WRONG_PHOTO + " After the user approves, replace it with set_label_photo and another link.";

/** What the AI checks in labels already in the cellar. */
export const CHECK_EXISTING =
  "The label photos in the cellar now, as the app shows them. If one shows another wine, a label that is cut off, sideways or crooked, or a tiny blurry image, offer to replace it (set_label_photo).";

/** Each wine's suggestions: the pending one's link, and the links the user rejected. */
export type WineSuggestions = { pending: string | null; rejected: string[] };

export async function loadSuggestions(db: Db, wineIds: string[]): Promise<Map<string, WineSuggestions>> {
  const out = new Map<string, WineSuggestions>();
  if (wineIds.length === 0) return out;
  const { data } = await db.from("label_suggestions").select("wine_id, status, source").in("wine_id", wineIds);
  for (const r of data ?? []) {
    const s = out.get(r.wine_id) ?? { pending: null, rejected: [] };
    if (r.status === "pending") s.pending = r.source;
    else s.rejected.push(r.source);
    out.set(r.wine_id, s);
  }
  return out;
}

/** True when the user already rejected a photo from this link for the wine (same address, ignoring a trailing slash and case). */
export function wasRejected(s: WineSuggestions | undefined, link: string): boolean {
  const norm = (u: string) => u.trim().replace(/\/+$/, "").toLowerCase();
  return !!s?.rejected.some((r) => norm(r) === norm(link));
}

/** One line for the tool reply about a saved photo: what to tell the user when it is not an exact match. */
export function savedNote(who: string, match: ImageMatch, siteUrl: string, year: number | null = null): string {
  if (match === "exact") return `${who}: label image saved (tell the user it is a photo from the web, and they can replace it with their own on the bottle's card).`;
  const what = match === "other_vintage" ? `a photo of another vintage of this wine${year ? ` (${year})` : ""}` : "a photo you are not sure is this exact label";
  return `${who}: label image saved, but it is ${what}. If you have not looked for a closer vintage yet, search once more for one now (labels change over the years). Tell the user plainly (e.g. "I only found the 2022 label, not the 2021, so I used it"), and that they can keep it or replace it with their own photo on the bottle's card or at ${labelsPage(siteUrl)}.`;
}

/**
 * What the AI tells the user about label photos, once it is done searching
 * (the user's rules, 4 Dec 2026): what was saved and what was not, in plain
 * words; for a wine without one, whether searching again may help.
 */
export function tellUser(siteUrl: string): string {
  return (
    "When you answer the user (only after searching): tell them which wines got a photo and which did not, in plain words – never the technical side (links, sites, errors, sizes). " +
    "For a wine without one, say whether it is (1) not found yet – searching again later may help – or (2) there is no photo of this wine on the web at all, so searching again will not help; " +
    `either way they can take it themselves at ${labelsPage(siteUrl)}. Never claim a better photo does not exist on the web: you saw only part of it. ` +
    "If a saved photo shows more than the label or cuts it off, they can fix it with \"עריכת התמונה\" (Edit the photo) on the bottle's card."
  );
}

/**
 * How the AI searches for label photos: from several sites at once, and on
 * by itself. Many shops block our server, so a failed link says nothing about
 * whether a photo exists (the user's rule, 4 Dec 2026). In every photo tool.
 */
export const SEARCH_RULES =
  "How to search: run a real web or image search per wine and send links from several different sites in one call; never build or guess a link. " +
  "The best photo is a shop's: one bottle standing alone on a plain background, where the app finds the label by itself. " +
  // Two wines sold in every branch of an Israeli chain were "not found": one is listed there only in
  // Hebrew, and the other's label shows the wine's line, not the winery (15 Dec 2026).
  "Found little? Search another way: the wine's name in Hebrew (Israeli shops list foreign wines in Hebrew letters), the real winery behind the label (the big name on it may be only the wine's line), the name without the vintage or with the appellation. " +
  "Many sites block our server's downloads, so a failed link says nothing about whether a photo exists: do not send that site again, move on to others. " +
  "A failed first try is normal: keep going by yourself, round after round, as long as you have another way to search, before you answer or ask the user.";

/** The first line of a reply where some wines got no photo: the AI goes on by itself instead of asking the user. */
export function keepGoing(count: number): string {
  return count
    ? `KEEP GOING: ${count} wine(s) are not saved yet. Do not answer or ask the user yet: search again now and call again with links from sites not tried yet (up to ${MAX_LINKS} per wine). Answer only when you have run out of other ways to search.`
    : "";
}

/**
 * The line for a wine none of whose links worked: which sites failed and why,
 * and a nudge when they were all one site (Gemini sent two links from the same
 * shop and gave up, 4 Dec 2026).
 */
export function notSavedLine(name: string, failed: { link: string; reason: string }[]): string {
  const sites = new Set(failed.map((f) => siteOf(f.link)));
  const oneSite = failed.length > 1 && sites.size === 1 ? ` All of these were from one site (${[...sites][0]}): try other sites now.` : "";
  return `${name}: label image NOT saved – ${whyNone(failed)}.${oneSite}`;
}

/** The closing line when some wines are left without a photo. */
export function missingNote(count: number, siteUrl: string): string {
  return count
    ? `${count} wine(s) have no label photo now: give them one with set_label_photo before telling the user. ${tellUser(siteUrl)}`
    : "";
}

/** How many of these wines are in the cellar with no label photo (after adding them). */
export async function countMissing(db: Db, cellarId: string, wines: { winery: string; name: string }[]): Promise<number> {
  if (wines.length === 0) return 0;
  const { data } = await db.from("wines").select("id, winery, name").eq("cellar_id", cellarId).is("label_image_path", null);
  // A wine whose photo waits for the user's approval is not missing one.
  const { data: pending } = await db.from("label_suggestions").select("wine_id").eq("cellar_id", cellarId).eq("status", "pending");
  const waiting = new Set((pending ?? []).map((p) => p.wine_id));
  const key = (w: { winery: string; name: string }) => `${w.winery.toLowerCase()}|${w.name.toLowerCase()}`;
  const wanted = new Set(wines.map(key));
  return (data ?? []).filter((w) => wanted.has(key(w)) && !waiting.has(w.id)).length;
}

/** Where a wine's label photo came from: none, the user's own, or an AI's find on the web. */
export function labelKind(path: string | null): "none" | "own" | "web" {
  return !path ? "none" : path.includes("/web-") ? "web" : "own";
}

/** The wines whose "winery name" contains the query (as wine_details searches). */
export function matchingWines<W extends { winery: string; name: string }>(wines: W[], query: string): W[] {
  const q = query.trim().toLowerCase();
  return wines.filter((w) => `${w.winery} ${w.name}`.toLowerCase().includes(q));
}

/** A line per matching wine for wine_details, so the AI knows which photos exist and where they came from. */
export function formatLabelPhotos(
  wines: { id?: string; winery: string; name: string; label_image_path: string | null }[],
  query: string,
  siteUrl: string,
  suggestions: Map<string, WineSuggestions> = new Map(),
): string {
  const hits = matchingWines(wines, query);
  if (hits.length === 0) return "";
  const say = { none: "none yet (set_label_photo, or the user takes it at " + labelsPage(siteUrl) + ")", own: "the user's own photo", web: "from the web (found by an AI; may be another vintage)" };
  const extra = (id: string | undefined) => {
    const s = id ? suggestions.get(id) : undefined;
    if (!s) return "";
    return [
      s.pending ? `; a photo you suggested waits for the user's approval at ${labelsPage(siteUrl)}` : "",
      s.rejected.length ? `; the user rejected photos from: ${s.rejected.slice(-3).join(", ")} (never suggest those again)` : "",
    ].join("");
  };
  return ["", "Label photo:", ...hits.slice(0, 10).map((w) => `${w.winery} – ${w.name}: ${say[labelKind(w.label_image_path)]}${extra(w.id)}`)].join("\n");
}

/** A label narrower than this looks blurry on the card (photos imported from the old app are about 180px). */
export function isSmallLabel(width: number): boolean {
  return width < MIN_LABEL_WIDTH;
}

/** The wines whose label photo is too small to look sharp, with its width. Reads each file's header, a few at a time. */
export async function findSmallLabels(
  db: Db,
  wines: { winery: string; name: string; label_image_path: string | null }[],
): Promise<{ winery: string; name: string; width: number }[]> {
  const withPhoto = wines.filter((w) => w.label_image_path);
  const small: { winery: string; name: string; width: number }[] = [];
  for (let i = 0; i < withPhoto.length; i += 8) {
    const batch = await Promise.all(
      withPhoto.slice(i, i + 8).map(async (w) => {
        const shownPhoto = await storedLabel(db, w.label_image_path!);
        const width = shownPhoto ? await imageWidth(shownPhoto) : null;
        return width !== null && isSmallLabel(width) ? { winery: w.winery, name: w.name, width } : null;
      }),
    );
    small.push(...batch.filter((b) => b !== null));
  }
  return small;
}

/** What the AI looks for when it picks among the options of compare_label_photos. */
export const PICK_OPTION =
  "Each working option is shown as the app will save it: the photo on the bottle card, and on its right how it looks in the fridge. " +
  "Look at every image before you pick, and read the winery and the wine's name on each label. Pick, for each wine, the option that shows this wine's front label (read the name; read the vintage if you can), upright, not cut off, and readable in the fridge view. " +
  "Save your pick with set_label_photo and that option's link: it saves exactly what you see here. Send only that one link. Set image_match honestly (another vintage on the label = other_vintage), and label_year when you can read it. " +
  SAME_DESIGN + " " +
  "If no option fits a wine, find other links and compare again (when a shop blocks its page, send the photo's own link, the image file, instead: sites rarely block their photos); never save an option you would not show the user.";

/** `current`: the width of the wine's current photo, when this option is not sharper than it. */
export type LabelOption = { link: string; ok: true; width: number; jpeg: string; current?: number; found?: boolean; year?: number } | { link: string; ok: false; reason: string };

/** Fetches each link as set_label_photo would save it, without saving anything, for the AI to compare. */
export async function labelOptions(wine: WineName, links: string[], currentWidth: number | null, vintages: (number | null)[] = []): Promise<LabelOption[]> {
  const one = async (raw: string): Promise<LabelOption> => {
    const link = raw.trim();
    // Fetched as a first photo, so the AI also sees one that is not sharper
    // than the current photo: only it can tell whether the current one is wrong.
    const img = await fetchLabelImage(link, null, wineWords(wine.winery, wine.name));
    if (!img.ok) return { link, ok: false, reason: img.reason };
    const jpeg = await optionPreview(img.webp);
    if (!jpeg) return { link, ok: false, reason: "the photo could not be drawn" };
    const otherYear = checkedMatch("exact", link, null, vintages).year;
    const notSharper = currentWidth !== null && tooSmall(img.width, currentWidth) !== null;
    return { link, ok: true, width: img.width, jpeg, found: img.found, ...(notSharper ? { current: currentWidth } : {}), ...(otherYear ? { year: otherYear } : {}) };
  };
  // At most 4 downloads at once, so a call stays within the function's memory.
  const options: LabelOption[] = [];
  for (let i = 0; i < links.length; i += 4) options.push(...(await Promise.all(links.slice(i, i + 4).map(one))));
  return options;
}

/** Most links per wine: each is tried until one works, so one blocked site never leaves a wine without a photo. */
export const MAX_LINKS = 8;

/** The links to try for a wine, in order: trimmed, each once, at most MAX_LINKS. */
export function linksToTry(first: string | undefined, more: string[] | undefined): string[] {
  return [...new Set([first ?? "", ...(more ?? [])].map((l) => l.trim()).filter(Boolean))].slice(0, MAX_LINKS);
}

/** Why none of a wine's links worked, short: each site once with its reason. */
export function whyNone(failed: { link: string; reason: string }[]): string {
  // One reason per kind of failure, with every site it hit: the same long reason twice only buries the next one.
  const byReason = new Map<string, string[]>();
  for (const f of failed) byReason.set(f.reason, [...new Set([...(byReason.get(f.reason) ?? []), hostOf(f.link)])]);
  return [...byReason].map(([reason, hosts]) => `${hosts.join(", ")}: ${reason}`).join("; ");
}

function hostOf(link: string): string {
  try {
    return new URL(link).host.replace(/^www\./, "");
  } catch {
    return link.slice(0, 40);
  }
}

/** The site behind a host, for telling sites apart: static.millesima.com and millesima.fr are one shop, shop.co.il is "shop". */
export function siteOf(link: string): string {
  const parts = hostOf(link).split(".");
  parts.pop();
  if (parts.length > 1 && ["co", "com", "org", "net", "ac", "gov"].includes(parts[parts.length - 1])) parts.pop();
  return parts[parts.length - 1] ?? link;
}

/** The reply of compare_label_photos: a line per option, and the working ones as images after the text. */
export function formatOptions(wines: { who: string; options: LabelOption[] }[]) {
  const lines: string[] = [];
  const shown: ShownLabel[] = [];
  for (const w of wines) {
    const working = w.options.filter((o) => o.ok).length;
    lines.push(`${w.who}: ${working} of ${w.options.length} option(s) work.`);
    w.options.forEach((o, i) => {
      const n = `option ${i + 1} (${o.link})`;
      if (o.ok) {
        const smaller = o.current ? ` Not sharper than the wine's current photo (${o.current}px): save it only if the current photo is wrong (not this wine's front label), with current_is_wrong: true.` : "";
        lines.push(`- ${n}: works, label ${o.width}px wide – see "${w.who} – option ${i + 1}" below.${o.found === false ? " The label was not found in it, so the photo is shown whole: if it shows more than the label, prefer another option, or save it and crop it with label_box." : ""}${o.year ? ` Its page is of the ${o.year} vintage, not the user's: check the design.` : ""}${smaller}`);
        shown.push({ who: `${w.who} – option ${i + 1}`, jpeg: o.jpeg });
      } else lines.push(`- ${n}: does not work – ${o.reason}.`);
    });
  }
  return { lines, shown };
}
