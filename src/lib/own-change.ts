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
