// Short, plain-text answers for AI tools (spec: short answers, robust for
// weaker models). Pure, so they are tested.

import { SHEKEL, withSign, type CurrencySymbol } from "../currency";
import type { ListRow } from "../bottle-list";
import type { HistoryEntry } from "../fridges";

import type { DrinkState } from "../drink-state";

const STATE_EN: Record<DrinkState, string> = {
  past: "past its peak – drink soon",
  now: "at its peak",
  soon: "at peak, can wait a year",
  hold: "at peak, can hold for years",
  near: "window opens next year",
  young: "not ready yet",
  none: "no drinking window recorded",
};

/** One line per vintage: "Yatir – Forest 2019 ×2 · at its peak · shelf 3 · ₪180". */
export function formatRows(rows: ListRow[], limit = 40, places?: Map<string, string>, symbol: CurrencySymbol = SHEKEL): string {
  if (rows.length === 0) return "No bottles match.";
  const lines = rows.slice(0, limit).map((r) => {
    const b = r.first;
    const parts = [
      `${b.winery} – ${b.name} ${b.year ?? "NV"}${r.bottles.length > 1 ? ` ×${r.bottles.length}` : ""}`,
      b.type,
      b.body ? `${b.body.replace("_", "-")} body` : "",
      STATE_EN[b.state],
      b.drinkBy ? `drink by ${b.drinkBy}` : "",
      places ? whereAll(r, places) : b.where,
      b.price !== null ? withSign(b.price, symbol) : "",
      notesOf(r, places),
    ];
    return `- ${parts.filter(Boolean).join(" · ")}`;
  });
  const more = rows.length > limit ? `\n…and ${rows.length - limit} more. Narrow the search.` : "";
  return lines.join("\n") + more;
}

/**
 * The user's notes on a vintage's bottles. One note shared by all of them is
 * shown once; otherwise each note says where its bottle is, so the AI can
 * change just that one (edit_wine with `at`).
 */
function notesOf(r: ListRow, places?: Map<string, string>): string {
  const noted = r.bottles.filter((b) => b.note);
  if (noted.length === 0) return "";
  if (noted.length === r.bottles.length && new Set(noted.map((b) => b.note)).size === 1) return `note: "${noted[0].note}"`;
  return noted.map((b) => `note (${places?.get(b.id) ?? b.where}): "${b.note}"`).join(" · ");
}

/** Where each bottle of a vintage is, exactly (fridge, shelf, zone, slot): the AI needs it to name one of them. */
function whereAll(r: ListRow, places: Map<string, string>): string {
  const all = r.bottles.map((b) => places.get(b.id) ?? (b.status === "in_transit" ? "on the way" : "outside the fridge (shelf 0)"));
  const counted = new Map<string, number>();
  for (const w of all) counted.set(w, (counted.get(w) ?? 0) + 1);
  return [...counted].map(([w, n]) => (n > 1 ? `${w} (×${n})` : w)).join("; ");
}

export function formatHistory(entries: HistoryEntry[], limit: number): string {
  if (entries.length === 0) return "Nothing drunk yet.";
  return entries
    .slice(0, limit)
    .map((t) => `- ${t.tastedOn}: ${t.title} ${t.year ?? "NV"}${t.place ? ` (${t.place})` : ""}${t.score !== null ? ` · rated ${t.score}/5` : ""}${t.notes ? ` – ${t.notes}` : ""}`)
    .join("\n");
}

/**
 * Everything about the wines matching a search: each vintage with its
 * bottles (where, readiness, price) and what the household said when they
 * drank it. For "what do we know about X?" questions.
 */
export function formatWineDetails(rows: ListRow[], history: HistoryEntry[], query: string, places?: Map<string, string>, symbol: CurrencySymbol = SHEKEL): string {
  const q = query.trim().toLowerCase();
  const drank = history.filter((h) => h.title.toLowerCase().includes(q));
  if (rows.length === 0 && drank.length === 0) return `Nothing in the cellar or the history matches "${query}". Try search_cellar with fewer words.`;
  const lines: string[] = [];
  if (rows.length) {
    lines.push("In the cellar:", formatRows(rows, 15, places, symbol));
  }
  if (drank.length) {
    lines.push("", "Drunk before:", formatHistory(drank, 10));
  }
  return lines.join("\n");
}

type DraftGaps = {
  winery: string;
  name: string;
  price: number | null;
  grape: string;
  body?: string | null;
  country: string;
  region: string;
  drinkFrom: number | null;
  drinkTo: number | null;
  image: string;
  kosher?: string;
  alcohol?: number;
};

/**
 * The optional details a user left out of something the AI just added
 * (a fridge's model, a wish's link…), so the AI tells them what else they
 * can fill in. Leaving them empty is fine: the AI offers, it does not press.
 */
export function optionalLeft(what: string, missing: string[]): string {
  if (missing.length === 0) return "";
  return `${what}: optional and still empty – ${missing.join(", ")}. Tell the user in one short line that they can add these if they want (tell you now, or on the site later); leaving them empty is fine.`;
}

/**
 * ChatGPT (6 Dec 2026) entered a whole fridge, said "price and photo still
 * missing" after every shelf, and at the end promised to finish "in a task"
 * and let her know: nothing runs once the chat is idle, so it never happened.
 */
const LATER_IS_NEVER =
  "If the user is entering a fridge shelf by shelf and wants to go on, you may add the next shelf first, but fill in every shelf's gaps in this chat before you call the work done. You can work only while the user is in this chat: never say you will do it later, in the background, in a scheduled task or a reminder.";

/** The user never heard that label photos were possible (same chat): the reply asks it, since not every AI reads the server instructions. */
const PHOTO_CHOICE =
  "Label photos: unless the user already chose, ask them once, in plain words, whether you should find the label photos on the web for them (you can, it takes a little longer) or they prefer to photograph the bottles themselves in the app's label photos page. Photos they send in this chat cannot be saved to the app.";

/**
 * What is still empty in bottles the AI just added or suggested, so it has
 * to tell the user (weaker models skip the server instructions, but always
 * read a tool's reply). The label photo is reported separately.
 */
export function reportGaps(drafts: DraftGaps[], canFix = false): string[] {
  const lines = drafts.flatMap((d) => {
    const missing = [
      d.drinkFrom === null && d.drinkTo === null ? "drinking window" : "",
      d.price === null ? "price" : "",
      d.grape ? "" : "grape",
      d.body ? "" : "body",
      d.country || d.region ? "" : "country/region",
      d.kosher ? "" : "kosher",
      d.alcohol ? "" : "alcohol %",
      d.image ? "" : "label photo",
    ].filter(Boolean);
    return missing.length ? [`${d.winery} – ${d.name}: still empty – ${missing.join(", ")}.`] : [];
  });
  // Every AI reads the tool reply, but not all of them read the server
  // instructions (ChatGPT, 28 Nov 2026, filled half the fields and asked
  // nothing). So the reply says plainly, step by step, what to do next.
  const anyGaps = lines.length > 0;
  const steps = canFix
    ? [
        anyGaps
          ? "1. Fill it in yourself now, in this same turn, before you reply: search the web for every empty detail above, then save it – edit_wine for drinking window, peak, price (a typical price at an Israeli shop is fine, say it is an estimate), grape, body, country, region, kosher and alcohol; set_label_photo for the label photo (if a link failed, try another shop's product page or the image file's own link). Do not hand these to the user before you have tried, and do not just report them as missing."
          : "1. Everything that can be looked up is filled in.",
        ...(anyGaps ? [LATER_IS_NEVER] : []),
        "2. Then ask the user, in one short message, only what they alone know: what they actually paid (if it differs from your estimate), a personal note for the bottle (a gift, an occasion, where they bought it), and anything you could not find.",
        "3. And tell them in one line which details came from the web and which from your own knowledge (estimates).",
      ]
    : [
        anyGaps
          ? "1. These are drafts, so you cannot fill them now: tell the user which details are still empty (above) and that they can complete them on the draft before approving it, or approve and ask you to fill them in afterwards."
          : "1. Everything that can be looked up is filled in.",
        "2. Ask the user, in one short message, only what they alone know: what they actually paid, and a personal note for the bottle (a gift, an occasion, where they bought it).",
        "3. And tell them in one line which details came from the web and which from your own knowledge (estimates).",
      ];
  const photos = drafts.some((d) => !d.image) ? [PHOTO_CHOICE] : [];
  return [...lines, "What to do now:", ...steps, ...photos, "They can also set the best years (peak) or the bottle shape, if they want."];
}

/**
 * Places are numbers for the tools ("zone 2"), but a person looks for "the
 * front row, third from the right", so the AI says it that way.
 */
export const PLACE_WORDS =
  "When you tell the user where a bottle is, say it as they see the fridge: the shelf, the zone's name in plain words (e.g. \"קדמי\" → the front row, " +
  "\"שכבה עליונה\" → the upper layer) rather than \"zone 2\", and the slot counted from the right (slot 1 = rightmost). Shelf 0 is only for the tools: to the user it is \"outside the fridge\".";

/** search_cellar shows a short line per vintage; the rest is one call away. */
export const MORE_DETAILS =
  "Grape, country, kosher, alcohol, peak years, the price paid and the label photo of a wine, and which of them are still empty: wine_details.";

/**
 * Gemini asks the user to approve each kind of action the first time. That
 * is tiring, and one setting approves them all, so the AI tells the user once.
 */
/**
 * How a region and a note are written (7 Dec 2026): ChatGPT wrote the region
 * "למרגלות תל שיפון, צפון הגולן, ישראל" and filled notes with where it found
 * each detail. The user wants the AI told exactly what belongs there, not
 * blocked: these go in every tool that saves them, and a reply that saved a
 * note says it again (ChatGPT reads replies more than descriptions).
 */
export const REGION =
  "The wine-growing area, as a short name the way wine maps and shops write it (e.g. רמת הגולן, גליל עליון, Napa Valley, Toscana). Only the area: not the country (it has its own field), not a village, hill or vineyard inside it, and no describing words like \"at the foot of\"";
export const NOTE =
  "A note about the wine itself worth keeping: e.g. a gift from Dan, an occasion to open it, what the user said about it. Never technical details of how you found its information (sources, sites, dates you checked, that a price is the winery's or a shop's, that a window or peak is estimated, which vintage a web photo shows): those are not about the wine. Leave it out when there is nothing like that";
export const NOTE_REMINDER =
  "Notes are saved as you sent them. A note is only about the wine itself (a gift, an occasion, what the user said about it), never how you found its details (sources, sites, estimates, a shop's price): if a note you sent is like that, fix it with edit_wine (note: \"\" clears it).";

export const APPROVE_ALL =
  "If the user had to approve this action in the chat (Gemini asks for each new kind of action), tell them once per chat, in one short line, " +
  "that they can stop these questions: in Gemini's settings, Personalized AI → Connected apps → Wine Cellar (gemini.google.com/customize/connectors), " +
  "choose \"Always allow\" next to \"Write / delete\" and \"Read only\". In other AI apps: the app's settings for the Wine Cellar connector.";

export type WineFacts = {
  winery: string;
  name: string;
  grape: string | null;
  country: string | null;
  region: string | null;
  kosher: "yes" | "no" | "unknown";
  shape: "standard" | "burgundy";
  vintages: {
    year: number | null;
    drinkFrom: number | null;
    drinkTo: number | null;
    peakFrom: number | null;
    peakTo: number | null;
    alcohol: number | null;
    /** One per bottle still in the cellar. */
    prices: { paid: number | null; regular: number | null; gift: boolean }[];
    /** The pages saved on its bottles (a shop or the winery), each once. */
    links: string[];
    /** Sizes set on its bottles ("1 magnum"); an ordinary bottle has none. */
    sizes?: string[];
  }[];
};

const range = (from: number | null, to: number | null) => (from && to ? `${from}–${to}` : from ? `from ${from}` : to ? `until ${to}` : "");

/**
 * Every detail edit_wine can change, as it is now, and what is still empty,
 * so the AI reads back what it can write (it could not see grape, kosher,
 * alcohol, peak or the price paid before) and fills only what is missing.
 */
export function formatWineFacts(wines: WineFacts[], symbol: CurrencySymbol = SHEKEL): string {
  const amounts = (xs: (number | null)[]) => [...new Set(xs.filter((x) => x !== null))].map((x) => withSign(x, symbol)).join("/");
  if (wines.length === 0) return "";
  const lines = wines.filter((w) => w.vintages.length > 0).slice(0, 10).flatMap((w) => {
    const head = [
      w.grape ? `grape ${w.grape}` : "",
      [w.country, w.region].filter(Boolean).join(", "),
      w.kosher === "unknown" ? "" : w.kosher === "yes" ? "kosher" : "not kosher",
      w.shape === "burgundy" ? "burgundy bottle" : "standard bottle",
    ].filter(Boolean);
    const empty = [w.grape ? "" : "grape", w.country || w.region ? "" : "country/region", w.kosher === "unknown" ? "kosher" : ""].filter(Boolean);
    const vintages = w.vintages.map((v) => {
      const paid = amounts(v.prices.map((p) => p.paid));
      const regular = amounts(v.prices.map((p) => p.regular));
      const gifts = v.prices.filter((p) => p.gift).length;
      const parts = [
        range(v.drinkFrom, v.drinkTo) ? `window ${range(v.drinkFrom, v.drinkTo)}` : "",
        range(v.peakFrom, v.peakTo) ? `peak ${range(v.peakFrom, v.peakTo)}` : "",
        v.alcohol ? `${v.alcohol}%` : "",
        paid ? `paid ${paid}` : "",
        regular ? `shelf price ${regular}` : "",
        gifts ? `${gifts} a gift` : "",
        ...v.links.map((l) => `link ${l}`),
        ...(v.sizes ?? []),
      ].filter(Boolean);
      const vEmpty = [
        v.drinkFrom || v.drinkTo ? "" : "drinking window",
        v.alcohol ? "" : "alcohol %",
        paid || gifts ? "" : "price paid",
      ].filter(Boolean);
      return `  ${v.year ?? "NV"}: ${parts.join(" · ") || "nothing recorded"}${vEmpty.length ? ` (empty: ${vEmpty.join(", ")})` : ""}`;
    });
    return [`${w.winery} – ${w.name}: ${head.join(" · ")}${empty.length ? ` (empty: ${empty.join(", ")})` : ""}`, ...vintages];
  });
  return ["", "Details (what edit_wine can change; peak and bottle shape are optional):", ...lines].join("\n");
}

type WineRow = {
  winery: string;
  name: string;
  grape: string | null;
  country: string | null;
  region: string | null;
  kosher: "yes" | "no" | "unknown";
  shape: "standard" | "burgundy";
  wine_vintages: {
    year: number | null;
    drink_from: number | null;
    drink_to: number | null;
    peak_from: number | null;
    peak_to: number | null;
    alcohol: number | null;
    bottles: { status: string; link_url?: string | null; size?: string | null; bottle_prices: unknown }[];
  }[];
};

/** The database rows (wine → vintages → bottles → price) as WineFacts, keeping only vintages with bottles in the cellar. */
export function toWineFacts(rows: WineRow[]): WineFacts[] {
  const one = <T,>(x: T | T[] | null | undefined): T | undefined => (Array.isArray(x) ? x[0] : (x ?? undefined));
  return rows.map((w) => ({
    winery: w.winery,
    name: w.name,
    grape: w.grape,
    country: w.country,
    region: w.region,
    kosher: w.kosher,
    shape: w.shape,
    vintages: w.wine_vintages
      .map((v) => ({
        year: v.year,
        drinkFrom: v.drink_from,
        drinkTo: v.drink_to,
        peakFrom: v.peak_from,
        peakTo: v.peak_to,
        alcohol: v.alcohol,
        prices: v.bottles
          .filter((b) => b.status !== "consumed")
          .map((b) => {
            const p = one(b.bottle_prices as { paid: number | null; regular: number | null; is_gift: boolean } | null);
            return { paid: p?.paid ?? null, regular: p?.regular ?? null, gift: p?.is_gift ?? false };
          }),
        links: [...new Set(v.bottles.filter((b) => b.status !== "consumed" && b.link_url).map((b) => b.link_url as string))],
        sizes: sizeCounts(v.bottles.filter((b) => b.status !== "consumed").map((b) => b.size ?? null)),
      }))
      .filter((v) => v.prices.length > 0)
      .sort((a, b) => (a.year ?? 0) - (b.year ?? 0)),
  }));
}

const CHANGE_WORDS: Record<string, string> = {
  add_bottles: "added",
  drink: "marked as drunk",
  move: "moved",
  delete: "deleted",
  edit: "details edited",
  wishlist: "added to the wishlist",
  taste: "tasting logged",
  fridge: "fridge changed",
  label: "label photo set",
};

/** One line about a change the AI made, for undo_changes: "Antinori – Tignanello 2019: marked as drunk (2026-12-02)". */
export function describeChange(kind: string, payload: unknown, when: string | null): string {
  const p = (payload ?? {}) as { winery?: string; name?: string; year?: number | null; fridge?: string; created?: boolean; moved?: number; removed?: boolean; edited?: boolean };
  let what = CHANGE_WORDS[kind] ?? kind;
  if (kind === "fridge" && p.created) what = "fridge created";
  if (kind === "fridge" && p.moved) what = `${p.moved} bottles moved together`;
  if (kind === "wishlist" && p.removed) what = "removed from the wishlist";
  if (kind === "taste" && p.edited) what = "tasting edited";
  const title = kind === "fridge" ? (p.fridge ?? "") : [p.winery, p.name].filter(Boolean).join(" – ") + (p.year === undefined ? "" : ` ${p.year ?? "NV"}`);
  return `${title || "?"}: ${what}${when ? ` (${when.slice(0, 10)})` : ""}`;
}

/**
 * When the server saved something other than what the AI sent (a grape
 * cleaned, a wine matched to its existing name), the AI is told, so it does
 * not report the old form to the user and uses the new one from now on.
 */
export function savedDifferently(name: string, field: "grape", sent: string | undefined, saved: string): string {
  const s = sent?.trim() ?? "";
  if (!s || s === saved) return "";
  const why = "the app writes a single-grape wine as the grape alone and a blend as its grapes and (בלנד) / (Blend), without shares or words like \"mostly\"";
  return `${name}: ${field} saved as "${saved}", not as you sent it ("${s}"): ${why}. Use this form from now on.`;
}

/** A size written only in the note ("magnum", "1.5 ליטר"): the app has a field for it, which the AI once said does not exist (15 Dec 2026). */
export function sizeInNote(name: string, note: string | undefined, size: string | undefined): string {
  if (size || !note || !/magnum|מגנום|half[- ]bottle|חצי בקבוק|(?<![\d.,])(?:1[.,]5|3|0?[.,]375)\s?(?:l\b|lt|liter|litre|ליטר)|(?<!\d)375\s?(?:ml|מ)/i.test(note)) return "";
  return `${name}: the note speaks of a bottle size. The app has its own field for it: if this bottle is that size, save it with edit_wine (size, and \`at\` for that one bottle) and take it out of the note.`;
}

export function sameWineNote(sent: { winery: string; name: string }, existing: { winery: string; name: string }): string {
  if (`${sent.winery}|${sent.name}`.toLowerCase() === `${existing.winery}|${existing.name}`.toLowerCase()) return "";
  return `"${sent.winery} – ${sent.name}" is already in the cellar as "${existing.winery} – ${existing.name}": saved under that name, so it stays one wine. Use that name from now on.`;
}

export function sameWineryNote(sent: string, existing: string): string {
  return `The winery "${sent}" is already in the cellar as "${existing}": this wine was saved under that name, so the winery is listed once. Use that name from now on. If the user wants the winery written differently, rename it in every one of its wines with edit_wine (new_winery).`;
}

/** "1 magnum", "2 half bottle": the sizes set on a vintage's bottles; unset (an ordinary bottle) says nothing. */
export function sizeCounts(sizes: (string | null)[]): string[] {
  const counts = new Map<string, number>();
  for (const s of sizes) if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
  return [...counts].map(([s, n]) => `${n} ${s.replace("_", " ")}${s === "half" ? " bottle" : ""}`);
}

