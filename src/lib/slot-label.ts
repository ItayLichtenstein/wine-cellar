/**
 * A wine's name in a fridge slot without a photo (decision 9א). Lines break
 * between words only. About 8 letters fit across the slot at 10.5px and 9 at
 * 9px, so a name with a longer word gets the smaller size, and a word that
 * does not fit even then is cut with "…" rather than split in two.
 */
export const BIG_FITS = 8;
export const SMALL_FITS = 9;

export function slotLabel(text: string): { size: string; text: string } {
  const words = text.split(/\s+/).filter(Boolean);
  const longest = Math.max(0, ...words.map((w) => [...w].length));
  if (longest <= BIG_FITS) return { size: "text-[10.5px]", text };
  const cut = words.map((w) => ([...w].length > SMALL_FITS ? [...w].slice(0, SMALL_FITS - 1).join("") + "…" : w));
  return { size: "text-[9px]", text: cut.join(" ") };
}
