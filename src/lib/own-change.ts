/**
 * A change this tab made refreshes the page itself, and a moment later the
 * realtime event for the same change arrives and would refresh it again
 * (two full home loads per drink, row 95). The page marks its own refresh
 * here, and RealtimeRefresh skips an event that lands right after it.
 */
const OWN_REFRESH_MS = 1500;
let lastOwnRefresh = 0;

/** Refresh the page's server data after a change this tab made. */
export function refreshAfterChange(router: { refresh: () => void }): void {
  lastOwnRefresh = Date.now();
  router.refresh();
}

/** True right after this tab refreshed itself (the event is its own change). */
export function refreshedJustNow(now = Date.now()): boolean {
  return now - lastOwnRefresh < OWN_REFRESH_MS;
}

/**
 * The database tags each change with a short hash of the session that made
 * it (migration 55). This is the same hash for this browser's session, so
 * a change by anyone else (a household member, the AI) always refreshes,
 * even if it lands right after this tab's own refresh.
 */
export async function sessionTag(sessionId: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sessionId));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

/** Whether a change event needs a refresh: anyone else's always, this session's only if the tab did not just refresh itself. */
export function isForeignChange(by: string | null | undefined, mine: string | null): boolean {
  return !by || !mine || by !== mine;
}
