import type { Locale } from "@/i18n/locales";
import { GRAPES } from "./grape-names";

/**
 * Country and grape names in the reader's language. Both are free text, saved
 * in whatever language they were typed ("ספרד", "Spain", "ק.ס", "Cab Sav"),
 * so they are recognized here and shown in the UI's language; nothing is
 * stored twice (ADR-free: display only). A value that is not recognized is
 * shown as it was typed.
 */

/** Folds the ways one name gets typed into one key: case, accents, geresh and quotes, dots, hyphens, final letters. */
export function nameKey(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // Latin accents: Mourvèdre = Mourvedre
    .replace(/[֑-ׇ]/g, "") // Hebrew vowel points
    .toLowerCase()
    .replace(/[׳״'"`’‘”“.]/g, "") // צ'ילה = צ׳ילה, ק"ס = ק.ס = קס
    .replace(/[-_‐–—]/g, " ")
    .replace(/[ךםןףץ]/g, (c) => ({ ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" })[c]!)
    .replace(/\s+/g, " ")
    .trim();
}

type Name = { he: string; en: string };

/** One index per kind: every known spelling's key → its names. */
function indexOf(entries: (Name & { aliases: readonly string[] })[]): Map<string, Name> {
  const index = new Map<string, Name>();
  for (const e of entries) for (const s of [e.en, e.he, ...e.aliases]) if (!index.has(nameKey(s))) index.set(nameKey(s), { he: e.he, en: e.en });
  return index;
}

/** Edit distance with swaps (Damerau), stopping early once past `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let best = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      best = Math.min(best, d[i][j]);
    }
    if (best > max) return max + 1;
  }
  return d[a.length][b.length];
}

/**
 * The name a typed value stands for: an exact spelling, else one small typo
 * away (one letter for names of 5+ letters, two for 9+), and only when one
 * name is that close, so a guess never swaps one grape for another.
 */
const found = new WeakMap<Map<string, Name>, Map<string, Name | null>>();

function find(index: Map<string, Name>, value: string): Name | null {
  const key = nameKey(value);
  if (!key) return null;
  const exact = index.get(key);
  if (exact) return exact;
  // A list shows the same few values many times: look each up once.
  const seen = found.get(index) ?? found.set(index, new Map()).get(index)!;
  if (seen.has(key)) return seen.get(key)!;
  const result = nearest(index, key);
  seen.set(key, result);
  return result;
}

function nearest(index: Map<string, Name>, key: string): Name | null {
  const max = key.length >= 9 ? 2 : key.length >= 5 ? 1 : 0;
  if (!max) return null;
  let best: Name | null = null;
  let bestAt = max + 1;
  let tie = false;
  for (const [k, name] of index) {
    const d = distance(key, k, Math.min(max, bestAt));
    if (d < bestAt) [best, bestAt, tie] = [name, d, false];
    else if (d === bestAt && best && name.en !== best.en) tie = true;
  }
  return best && !tie ? best : null;
}

let countries: Map<string, Name> | null = null;

/** Every country, from the names the browser (and Node) already know in both languages, plus wine places that are not states. */
function countryIndex(): Map<string, Name> {
  if (countries) return countries;
  const he = new Intl.DisplayNames("he", { type: "region" });
  const en = new Intl.DisplayNames("en", { type: "region" });
  const entries: (Name & { aliases: string[] })[] = [...COUNTRY_EXTRAS];
  const A = 65;
  for (let i = 0; i < 26; i++)
    for (let j = 0; j < 26; j++) {
      const code = String.fromCharCode(A + i, A + j);
      let e: string | undefined;
      try {
        e = en.of(code);
      } catch {
        continue;
      }
      if (!e || e === code || /unknown/i.test(e)) continue;
      entries.push({ he: he.of(code) ?? e, en: e, aliases: [] });
    }
  countries = indexOf(entries);
  return countries;
}

/** Names people use that the built-in list spells otherwise, or does not have (Scotland is not a state). */
const COUNTRY_EXTRAS: (Name & { aliases: string[] })[] = [
  { he: "ארצות הברית", en: "United States", aliases: ['ארה"ב', "ארהב", "אמריקה", "USA", "U.S.A.", "America", "United States of America"] },
  { he: "בריטניה", en: "United Kingdom", aliases: ["UK", "U.K.", "Great Britain", "אנגליה", "England"] },
  { he: "סקוטלנד", en: "Scotland", aliases: [] },
  { he: "גאורגיה", en: "Georgia", aliases: ["גיאורגיה", "גרוזיה", "Sakartvelo"] },
  { he: "צ׳כיה", en: "Czechia", aliases: ["Czech Republic", "הרפובליקה הצ'כית"] },
  { he: "מקדוניה הצפונית", en: "North Macedonia", aliases: ["מקדוניה", "Macedonia"] },
  { he: "דרום אפריקה", en: "South Africa", aliases: ["SA", "RSA"] },
  { he: "ניו זילנד", en: "New Zealand", aliases: ["NZ", "ניו זלנד"] },
  { he: "ישראל", en: "Israel", aliases: ["ארץ ישראל"] },
];

let grapes: Map<string, Name> | null = null;
const grapeIndex = () => (grapes ??= indexOf(GRAPES.map(([en, he, ...aliases]) => ({ en, he, aliases }))));

const pick = (name: Name, locale: Locale) => (locale === "he" ? name.he : name.en);

/**
 * Already in the reader's script: shown as typed. Translating it would only
 * swap the user's own spelling ("ספרבי") or the label's local name
 * ("Garnacha", "Mazuelo") for ours.
 */
const inLocale = (text: string, locale: Locale) => /[\u0590-\u05ff]/.test(text) === (locale === "he");

/** A country in the reader's language ("ספרד" → "Spain"); unknown values as typed. */
export function countryName(value: string | null | undefined, locale: Locale): string {
  const v = value?.trim() ?? "";
  if (inLocale(v, locale)) return v;
  const name = v ? find(countryIndex(), v) : null;
  return name ? pick(name, locale) : v;
}

/**
 * Grapes in the reader's language, a blend too: "קברנה סוביניון 74%, מרלו
 * (בלנד)" → "Cabernet Sauvignon 74%, Merlot (Blend)". Shares, brackets and
 * the separators stay; each name is looked up on its own, also when joined by
 * "ו" ("קברנה ושיראז"). A part that is not recognized stays as typed.
 */
export function grapeNames(value: string | null | undefined, locale: Locale): string {
  let v = value?.trim() ?? "";
  if (!v) return "";
  // "טמפרניו (טינטה דל פאיס)": a local name of the same grape in brackets says nothing more once translated.
  v = v.replace(/([^,/;+&()]+?)\s*\(([^()]+)\)/g, (all, name: string, inner: string) => {
    if (inLocale(inner, locale)) return all;
    const [a, b] = [find(grapeIndex(), name), find(grapeIndex(), inner)];
    return a && b && a.en === b.en ? name : all;
  });
  return v.replace(/[^,/;+&()\d%]+/g, (chunk) => {
    const lead = chunk.match(/^\s*/)![0];
    const tail = chunk.match(/\s*$/)![0];
    const text = chunk.trim();
    if (!text) return chunk;
    return lead + grapePart(text, locale) + tail;
  });
}

function grapePart(text: string, locale: Locale): string {
  // An abbreviation ("ק.ס", "CS") is still spelled out, even in the reader's language.
  if (inLocale(text, locale) && nameKey(text).replace(/ /g, "").length > 3) return text;
  const whole = find(grapeIndex(), text);
  if (whole) return pick(whole, locale);
  // "X and Y", "X ו־Y", "X וY": both sides must be grapes, or it stays as typed.
  const joined = text.match(/^(.+?)\s+(?:and|ו[-־]?)\s*(.+)$/i) ?? text.match(/^(.+?)\s+ו(\S.*)$/);
  if (joined) {
    const [a, b] = [find(grapeIndex(), joined[1]), find(grapeIndex(), joined[2])];
    if (a && b) return `${pick(a, locale)}${locale === "he" ? " ו" : " and "}${pick(b, locale)}`;
  }
  return text;
}

/** One key per country, whatever language it was typed in: the stats and the filter count "ספרד" and "Spain" as one. */
export function countryKey(value: string, locale: Locale): string {
  return countryName(value, locale);
}
