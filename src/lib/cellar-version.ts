/**
 * Each cellar keeps the time of its last change (`cellars.changed_at`,
 * migration 70), and every live-sync message carries it. The app remembers
 * the newest one it has seen; back from the background, it reloads the page
 * only if the cellar changed after that.
 */

/** True if `latest` is a later change than `known` (null = nothing to compare). */
export function changedSince(latest: string | null | undefined, known: string | null): boolean {
  if (!latest || !known) return false;
  return Date.parse(latest) > Date.parse(known);
}

/** The later of two change times, ignoring a missing or unreadable one. */
export function newerTime(a: string | null, b: unknown): string | null {
  if (typeof b !== "string" || Number.isNaN(Date.parse(b))) return a;
  return !a || Date.parse(b) > Date.parse(a) ? b : a;
}
