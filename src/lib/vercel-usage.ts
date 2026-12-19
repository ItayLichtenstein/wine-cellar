/**
 * Usage job helpers (.github/workflows/usage.yml, ADR 0020). Pure, so they
 * are tested; the scripts in scripts/ do the calls.
 */

export type Deployment = { id: string; state: string; target: string | null; createdAt: number };

/** Keep the 10 newest READY production deployments (instant rollback) and anything from the last day. */
export const KEEP_READY_PRODUCTION = 10;
export const KEEP_NEWER_THAN_MS = 24 * 60 * 60 * 1000;

export function deploymentsToDelete(deployments: Deployment[], nowMs: number): string[] {
  const newestFirst = [...deployments].sort((a, b) => b.createdAt - a.createdAt);
  const keep = new Set(
    newestFirst
      .filter((d) => d.state === "READY" && d.target === "production")
      .slice(0, KEEP_READY_PRODUCTION)
      .map((d) => d.id),
  );
  return newestFirst.filter((d) => !keep.has(d.id) && nowMs - d.createdAt > KEEP_NEWER_THAN_MS).map((d) => d.id);
}

/**
 * `vercel remove --safe` skips deployments that hold an alias, but it also
 * finds no canceled or failed ones, and with nothing found it fails. Those
 * were never served, so no alias can point at them: they go without --safe.
 */
export function removalBatches(deployments: Deployment[], ids: string[]): { neverServed: string[]; safe: string[] } {
  const state = new Map(deployments.map((d) => [d.id, d.state]));
  return {
    neverServed: ids.filter((id) => state.get(id) === "CANCELED" || state.get(id) === "ERROR"),
    safe: ids.filter((id) => state.get(id) !== "CANCELED" && state.get(id) !== "ERROR"),
  };
}

/** `--safe` found nothing it may remove (all still have an alias): not a failure. */
export function isNothingUnaliased(cliOutput: string): boolean {
  return /could not find unaliased deployments/i.test(cliOutput);
}

/**
 * Did Vercel refuse the token (expired, revoked, missing scope)? The CLI's
 * JSON error says so with "login_required" or a 401/403; anything else is
 * a passing failure and only fails the run.
 */
export function isTokenRefused(cliOutput: string): boolean {
  return /login_required|not_authorized|forbidden|invalid_token|\b40[13]\b|token[^"]*not valid/i.test(cliOutput);
}

/** The once-a-day email when the token stops working. */
export function tokenAlert(now: Date): { key: string; subject: string; body: string } {
  return {
    key: `vercel-token:${now.toISOString().slice(0, 10)}`,
    subject: "מרתף יין – המפתח של Vercel הפסיק לעבוד",
    body: [
      "האיסוף של זמן השרת (usage.yml) ומחיקת הגרסאות הישנות נעצרו",
      "צריך ליצור מפתח חדש ב־https://vercel.com/account/tokens ולשים אותו בגיטהאב בסוד VERCEL_TOKEN",
    ].join("\n"),
  };
}
