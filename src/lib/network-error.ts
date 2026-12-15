/**
 * Telling a dropped connection from a real crash (pure, tested). A phone
 * that loses its network in the middle of a live refresh made the whole page
 * turn into the error screen, though nothing was wrong (15 Dec 2026).
 */

/** What Safari, Chrome and Firefox say when the network drops, and React when a reply is cut in the middle. */
const DROPPED = [/load failed/i, /failed to fetch/i, /networkerror/i, /network connection was lost/i, /internet connection appears to be offline/i, /connection closed/i];

export function isNetworkError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return DROPPED.some((re) => re.test(message));
}

/** Waits before each automatic retry; after the last one the user decides. */
const WAITS_MS = [300, 2000, 6000];
/** A drop this long after the last retry is a new one, with all its retries. */
const FORGET_MS = 60_000;

export type Retries = { used: number; last: number };

/**
 * How long to wait before retrying by itself, or null when it has tried
 * enough; and the count to keep for the next time. The count must outlive a
 * page reload, or a page that always fails would reload forever.
 */
export function nextRetry(before: Retries | null, now: number): { wait: number | null; after: Retries } {
  const used = before && now - before.last <= FORGET_MS ? before.used : 0;
  return { wait: WAITS_MS[used] ?? null, after: { used: used + 1, last: now } };
}
