/**
 * The direction of a free-text value by its first letter, whatever the app's
 * language: a Hebrew wine name sits on the right, an English one on the left
 * (the user's wish, 6 Dec 2026). dir="auto" alone did not move it, since the
 * card lines up its lines by the page's direction.
 */
export function textDir(text: string): "rtl" | "ltr" {
  const first = text.match(/[A-Za-zÀ-ɏ֐-׿؀-ۿ]/)?.[0];
  return first && /[֐-׿؀-ۿ]/.test(first) ? "rtl" : "ltr";
}
