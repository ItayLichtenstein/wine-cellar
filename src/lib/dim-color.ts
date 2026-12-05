/**
 * A colour under the sheets' dimming (black at 50%): "#2a0b12" or
 * "rgb(42, 11, 18)" → "#150609". The phone's status bar takes this colour
 * while a sheet is open, so it dims with the screen. Anything else is
 * returned as it is.
 */
export function dimColor(color: string): string {
  const c = color.trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(c);
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*1\s*)?\)$/i.exec(c);
  const parts = hex ? [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) : rgb ? rgb.slice(1, 4).map(Number) : null;
  if (!parts) return color;
  return "#" + parts.map((n) => Math.round(n / 2).toString(16).padStart(2, "0")).join("");
}
