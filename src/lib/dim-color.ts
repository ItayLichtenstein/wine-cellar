/**
 * A colour under the sheets' dimming (black at 50%): "#2a0b12" → "#150609".
 * Android paints its status bar in the page's theme colour, so while a sheet
 * is open the bar takes this colour and dims with the screen. Anything that
 * is not a 6-digit hex colour is returned as it is.
 */
export function dimColor(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const half = (i: number) => Math.round(parseInt(m[1].slice(i, i + 2), 16) / 2).toString(16).padStart(2, "0");
  return `#${half(0)}${half(2)}${half(4)}`;
}
