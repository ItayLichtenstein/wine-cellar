/**
 * The same wine written another way: "Vortman – Petit Shfeya" and "ורטמן –
 * פטי שפיה", "Domaine du Castel" and "קסטל". ChatGPT added a bottle under the
 * English name of a wine already in the cellar in Hebrew (6 Dec 2026), so one
 * wine became two, each with its own photo. Both are reduced to the
 * consonants they sound like; vowels and letters that are often vowels
 * (ו, י, ה, א, ע) are left out. A French or Italian "gn" is the sound "ny",
 * which Hebrew writes with נ alone: "Carignan" and "קריניאן" are one name
 * (11 Dec 2026, the same wine was added twice).
 */
const HEBREW: Record<string, string> = {
  ב: "b", ג: "g", ד: "d", ז: "z", ח: "k", ט: "t", כ: "k", ך: "k", ל: "l", מ: "m", ם: "m", נ: "n", ן: "n",
  ס: "s", פ: "p", ף: "p", צ: "s", ץ: "s", ק: "k", ר: "r", ש: "s", ת: "t",
};
// Words that say "a winery" in either language and are often left out.
const WINERY_WORDS = /\b(?:winery|wineries|wines|estate|cellars?|vineyards?|domaine|du|de|des|chateau|château|bodegas?|cantina|tenuta)\b|(?:^|\s)(?:יקבי|יקב|שאטו|כרמי|דומיין)(?=\s|$)/gi;

export function soundKey(value: string, winery = false): string {
  let s = value.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (winery) s = s.replace(WINERY_WORDS, " ");
  s = s
    .replace(/gn/g, "n") // Latin only: runs before Hebrew becomes letters
    .replace(/[֑-ׇ]/g, "")
    .replace(/[א-ת]/g, (c) => HEBREW[c] ?? "")
    .replace(/ph|f/g, "p")
    .replace(/sh|ch|tz|ts|c(?=[eiy])/g, "s")
    .replace(/ck|c|q/g, "k")
    .replace(/th/g, "t")
    .replace(/x/g, "ks")
    .replace(/j/g, "g")
    .replace(/[^a-z]/g, "")
    .replace(/[aeiouyhwv]/g, "");
  return s.replace(/(.)\1+/g, "$1");
}

/**
 * The wine already in the cellar that this one is, when its winery sounds the
 * same and its name too. Null when there is none, or more than one (then it
 * is not clear which, and the wine is added as it was written).
 */
export function findSameWine<W extends { winery: string; name: string }>(wines: W[], winery: string, name: string): W | null {
  const exact = wines.find((w) => w.winery.toLowerCase() === winery.toLowerCase() && w.name.toLowerCase() === name.toLowerCase());
  if (exact) return exact;
  const [k1, k2] = [soundKey(winery, true), soundKey(name)];
  if (!k1 || k2.length < 2) return null;
  const hits = wines.filter((w) => soundKey(w.winery, true) === k1 && soundKey(w.name) === k2);
  const unique = [...new Map(hits.map((w) => [`${w.winery}|${w.name}`, w])).values()];
  return unique.length === 1 ? unique[0] : null;
}

/**
 * The winery as the cellar already writes it, when the AI wrote it another
 * way ("Vortman" for "וורטמן"): a new wine of it is saved under that name,
 * so one winery is not listed twice (7 Dec 2026). When the cellar already
 * writes it both in Hebrew and in English, the spelling in the language the
 * AI wrote is kept. Null when the cellar writes it the same, has no such
 * winery, or it is not clear which spelling.
 */
export function findSameWinery(wines: { winery: string }[], winery: string): string | null {
  if (wines.some((w) => w.winery.toLowerCase() === winery.toLowerCase())) return null;
  const key = soundKey(winery, true);
  if (key.length < 2) return null;
  const names = [...new Set(wines.filter((w) => soundKey(w.winery, true) === key).map((w) => w.winery))];
  if (names.length === 1) return names[0];
  const sameScript = names.filter((n) => isHebrew(n) === isHebrew(winery));
  return sameScript.length === 1 ? sameScript[0] : null;
}

const isHebrew = (value: string) => /[א-ת]/.test(value);

/** Wines entered twice under two spellings (before findSameWine kept them one), each group by its names. */
export function writtenTwice(wines: { winery: string; name: string }[]): string[][] {
  const groups = new Map<string, Set<string>>();
  for (const w of wines) {
    const key = `${soundKey(w.winery, true)}|${soundKey(w.name)}`;
    if (key.endsWith("|") || key.startsWith("|")) continue;
    groups.set(key, (groups.get(key) ?? new Set()).add(`${w.winery} – ${w.name}`));
  }
  return [...groups.values()].filter((g) => g.size > 1).map((g) => [...g]);
}

