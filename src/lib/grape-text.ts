/**
 * The grape as the user wants it written (6 Dec 2026): a single-grape wine is
 * just the grape ("קברנה פרנק", not "100% קברנה פרנק"); a blend is its grapes
 * and the word blend ("קריניאן, סירה (בלנד)"), without shares or words like
 * "mostly". ChatGPT wrote "64% קריניאן, 20% ..." and "בעיקר קברנה סוביניון",
 * which also split one grape into many lines on the stats page.
 */
const SHARE = /\d+(?:[.,]\d+)?\s*%|%\s*\d+(?:[.,]\d+)?/g;
const FILLER = /^(?:בעיקר|בלנד של|בלנד|תערובת של|mostly|mainly|predominantly|primarily|majority|blend of|blend)\s+/i;
const BLEND_WORD = /\(?\s*(?:בלנד|blend)\s*\)?/gi;

export function cleanGrape(value: string): string {
  const text = value.replace(SHARE, " ").trim().replace(FILLER, "");
  if (!text) return "";
  const hebrew = /[֐-׿]/.test(text);
  const parts = text
    .replace(BLEND_WORD, (w, offset: number) => (offset === 0 && /^\s*(?:בלנד|blend)\s*$/i.test(text) ? w : ","))
    .split(/\s*[,/;+&]\s*|\s+(?:and|ו)\s+/i)
    .map((p) => p.replace(FILLER, "").replace(/[()]/g, "").replace(/\s+/g, " ").trim())
    .filter((p) => p && !/^(?:בלנד|blend)$/i.test(p));
  const unique = [...new Map(parts.map((p) => [p.toLowerCase(), p])).values()];
  if (unique.length === 0) return /בלנד|blend/i.test(text) ? (hebrew ? "בלנד" : "Blend") : "";
  // "Red Blend", "קברנה סוביניון (בלנד)": one name left, but the wine is still a blend.
  if (unique.length === 1 && !/בלנד|blend/i.test(text)) return unique[0];
  return `${unique.join(", ")} ${hebrew ? "(בלנד)" : "(Blend)"}`;
}
