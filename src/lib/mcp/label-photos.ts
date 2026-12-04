// Label photos an AI found on the web (ADR 0013): shared by suggest_bottles
// (new bottles) and set_label_photo (wines already in the cellar). The AI
// gives a link and says how well the photo matches; the server fetches it
// safely and keeps the link and the match on the file (storage metadata),
// so the nightly backup can skip it and fetch it again.

import { z } from "zod";
import type { Db } from "../fridges";
import { LABEL_BUCKET, MIN_LABEL_WIDTH, composeFrame, frameOf, frameTag } from "../label-image";
import { cropToBox, fetchLabelImage, framedPart, fridgePreview, imageWidth, labelPreview, optionPreview, serverThumb, type WebImage } from "../web-image";
import type { LabelBox } from "../label-image";
import { checkLabel, type WineName } from "../label-check";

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

export type SavedLabel = { ok: true; path: string; width: number; thumb: string | null; preview: { jpeg: string; width: number } | null; fridge: string | null } | { ok: false; reason: string };

/**
 * Fetches the photo from the link and stores it in the cellar's folder as
 * `web-<uuid>.webp`. `currentWidth`: the photo it replaces, so a smaller
 * photo that is still sharper than that one is accepted (see tooSmall).
 */
export async function saveWebLabel(db: Db, cellarId: string, wine: WineName, link: string, match: ImageMatch, currentWidth: number | null = null): Promise<SavedLabel> {
  return storeLabel(db, cellarId, await checked(await fetchLabelImage(link, currentWidth), wine), link, match);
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
  return storeLabel(db, cellarId, await checked(await cropToBox(shown, box), wine), link, match);
}

/** The photo only if the server's own look (checkLabel) finds this wine's front label in it. */
async function checked(img: WebImage, wine: WineName): Promise<WebImage> {
  if (!img.ok) return img;
  const verdict = await checkLabel(img.webp, wine);
  if (!verdict.ok) return verdict;
  // Cut to the label the check saw: the automatic cut keeps the bottle's
  // shoulder above a dark label, and the fridge then shows the shoulder.
  if (verdict.box) {
    const cut = await cropToBox(img.webp, verdict.box);
    // The original stays the same; the frame moves to the new cut inside it.
    if (cut.ok) return { ...cut, original: img.original, frame: img.frame && cut.frame ? composeFrame(img.frame, cut.frame) : undefined };
  }
  return img;
}

/** Stores a fetched or cropped photo in the cellar's folder, with its previews. */
async function storeLabel(db: Db, cellarId: string, img: WebImage, link: string, match: ImageMatch): Promise<SavedLabel> {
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
      return { ok: true, path: framed, width: img.width, thumb, preview, fridge };
    }
  }
  const path = `${cellarId}/web-${id}.webp`;
  const { error } = await db.storage.from(LABEL_BUCKET).upload(path, img.webp, { contentType: "image/webp", metadata: { source: link, match } });
  if (error) return { ok: false, reason: "storage error" };
  const [thumb, preview, fridge] = await Promise.all([serverThumb(img.webp), labelPreview(img.webp), fridgePreview(img.webp)]);
  return { ok: true, path, width: img.width, thumb, preview, fridge };
}

/** A stored label photo as the app shows it: only the part its frame shows. */
async function storedLabel(db: Db, path: string): Promise<Buffer | null> {
  const { data } = await db.storage.from(LABEL_BUCKET).download(path);
  return data ? framedPart(Buffer.from(await data.arrayBuffer()), frameOf(path)) : null;
}

/** The width of a stored label photo, or null if there is none or it cannot be read. */
export async function storedLabelWidth(db: Db, path: string | null): Promise<number | null> {
  if (!path) return null;
  const shown = await storedLabel(db, path);
  return shown ? imageWidth(shown) : null;
}

/**
 * True when the wine's current photo was checked and is not its front label
 * (a logo, a back label, another wine): then a replacement need not be
 * sharper than it. Unknown (no photo, the check is busy) is false.
 */
export async function currentIsWrong(db: Db, path: string | null, wine: WineName): Promise<boolean> {
  if (!path) return false;
  const shown = await storedLabel(db, path);
  if (!shown) return false;
  const verdict = await checkLabel(shown, wine);
  return !verdict.ok && !verdict.reason.startsWith("the photo could not be checked");
}

/** True when a photo was refused only because it is not sharper than the current one. */
export const refusedAsSmall = (reason: string) => reason.startsWith("the photo is too small");

/** The match the AI gave, or "exact" when it gave none or a word we do not know. */
export function matchFrom(value: string | undefined): ImageMatch {
  return IMAGE_MATCHES.find((m) => m === value) ?? "exact";
}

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
  "Check the fridge view too: it shows only the middle of the photo, so a small bottle on a large background or a whole-bottle photo can show no label there.";

/** What the AI checks in a label it just saved. */
export const CHECK_SAVED =
  "Below is each label photo you saved, as the app now shows it: the photo, then how it looks in the fridge. Look at both before telling the user it is done, and if one shows any of these, call set_label_photo again for that wine with another link (a close photo of the front label works best): " + WRONG_PHOTO +
  " When the right label is in the photo but small (a whole bottle, a wide background), crop it instead: set_label_photo with the same image_url and label_box around the front label.";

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
export function savedNote(who: string, match: ImageMatch, siteUrl: string): string {
  if (match === "exact") return `${who}: label image saved (tell the user it is a photo from the web, and they can replace it with their own on the bottle's card).`;
  const what = match === "other_vintage" ? "a photo of another vintage of this wine" : "a photo you are not sure is this exact label";
  return `${who}: label image saved, but it is ${what}. Tell the user plainly (e.g. "I only found the 2022 label, not the 2021, so I used it"), and that they can keep it or replace it with their own photo on the bottle's card or at ${labelsPage(siteUrl)}.`;
}

/**
 * What the AI tells the user about label photos: the outcome only, and for a
 * wine still without one, whether searching again may help (the user's rule,
 * 4 Dec 2026: "not found" alone does not say whether to ask again).
 */
export function tellUser(siteUrl: string): string {
  return (
    "What to tell the user about label photos (only once you are done searching): per wine, only the outcome in plain words – it has a photo now (say so if it is another vintage), or it has none. " +
    "Never the technical side (links, sites, errors, blocked downloads, sizes, pixels, the photo check). " +
    "Do not stop after one try: for a wine still without a photo, search again yourself (an image search, other shops, the winery's own site) and call again with new links, up to 3 rounds, before you answer the user. " +
    "Then, for a wine still without a photo, say which of two it is: (1) not found yet – searching again later may help; " +
    "or (2) there is no photo of this wine on the web – no image search or site showed this wine's label; " +
    `then say clearly that searching again will not help. Either way, add that they can take the photo themselves at ${labelsPage(siteUrl)}. ` +
    "Never make up a link: send only addresses you saw in search results or on a page. " +
    // Gemini said "I searched again, there is no better photo on the web" without
    // calling anything, and "both photos were updated" when one was not (4 Dec 2026).
    "Say only what the replies show: a wine is updated only if the reply says its photo was saved, and you searched again only if you called again. " +
    "Never tell the user a better photo does not exist on the web, or that every photo there is smaller than theirs: you saw only some of it. " +
    "When the user asks to replace a photo, they judged it bad: a sharp photo can still be wrong (a home snapshot, a bottle at an angle, a busy background). Look for a clean shop or winery photo; do not argue that the current one is good enough. " +
    "If a saved photo shows more than the label (the bottle's shoulder, background) or cuts the label off, and a better photo is not found, tell the user they can fix the cut themselves: \"עריכת התמונה\" (Edit the photo) on the bottle's card."
  );
}

/**
 * How the AI must search for label photos: actively, site after site. Many
 * shops block our server's downloads, so a failed link says nothing about
 * whether a photo exists (the user's rule, 4 Dec 2026).
 */
export const SEARCH_RULES =
  "Searching for label photos is your job, and you are expected to be persistent and active: keep going until every wine has a photo or you truly tried many sites. " +
  "Many sites block downloads by our server (it is not your mistake, and it does not mean there is no photo): a link that fails says only that this one site did not work. " +
  "So when a link fails or no photo is found at first, move on at once to other sites – other shops, the winery's own site, other image search results, the photo file itself instead of its page – and call again with the new links. " +
  "A first try that fails is normal: never stop, give up or ask the user after it.";

/** The first line of a reply where some wines got no photo: the AI goes on by itself instead of asking the user. */
export function keepGoing(count: number): string {
  return count
    ? `KEEP GOING: ${count} wine(s) are not saved yet. ${SEARCH_RULES} Do not answer the user and do not ask them yet: search again now for each with a real web or image search (never build or guess links yourself: send addresses exactly as the results show them; other shops, the winery's own site) and call again with up to ${MAX_LINKS} new links each, from sites not tried yet. Up to 3 rounds in all, then answer.`
    : "";
}

/** The closing line when some wines are left without a photo. */
export function missingNote(count: number, siteUrl: string): string {
  return count
    ? `${count} wine(s) have no label photo now. Before telling the user, try once more for each with another source. ${tellUser(siteUrl)}`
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
  "Pick, for each wine, the option that shows this wine's front label (read the name; read the vintage if you can), upright, not cut off, and readable in the fridge view. " +
  "Save your pick with set_label_photo and that option's link: it saves exactly what you see here. Set image_match honestly (another vintage on the label = other_vintage). " +
  "If no option fits a wine, find other links and compare again (when a shop blocks its page, send the photo's own link, the image file, instead: sites rarely block their photos); never save an option you would not show the user.";

export type LabelOption = { link: string; ok: true; width: number; jpeg: string } | { link: string; ok: false; reason: string };

/** Fetches each link as set_label_photo would save it, without saving anything, for the AI to compare. */
export async function labelOptions(wine: WineName, links: string[], currentWidth: number | null): Promise<LabelOption[]> {
  const one = async (raw: string): Promise<LabelOption> => {
    const link = raw.trim();
    const img = await checked(await fetchLabelImage(link, currentWidth), wine);
    if (!img.ok) return { link, ok: false, reason: img.reason };
    const jpeg = await optionPreview(img.webp);
    return jpeg ? { link, ok: true, width: img.width, jpeg } : { link, ok: false, reason: "the photo could not be drawn" };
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
  const host = (l: string) => {
    try {
      return new URL(l).host;
    } catch {
      return l.slice(0, 40);
    }
  };
  return failed.map((f) => `${host(f.link)}: ${f.reason}`).join("; ");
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
        lines.push(`- ${n}: works, label ${o.width}px wide – see "${w.who} – option ${i + 1}" below.`);
        shown.push({ who: `${w.who} – option ${i + 1}`, jpeg: o.jpeg });
      } else lines.push(`- ${n}: does not work – ${o.reason}.`);
    });
  }
  return { lines, shown };
}
