/**
 * Errors on users' devices (ADR 0019): what the browser sends to
 * report_client_error(). Pure, so it is tested; the sending is in
 * src/components/error-reporter.tsx.
 */

export type ErrorKind = "error" | "rejection" | "boundary" | "load";

export type ErrorReport = {
  kind: ErrorKind;
  message: string;
  detail: string | null;
  page: string;
  device: string;
};

/** Noise that is not ours: browser extensions, cross-origin scripts, a known harmless warning. */
const IGNORED = [/^Script error\.?$/i, /ResizeObserver loop/i, /extension:\/\//i];

/** The report for an error, or null when it is noise. The page keeps its path only (no ?query). */
export function toReport(kind: ErrorKind, error: unknown, href: string, userAgent: string): ErrorReport | null {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? "");
  const detail = error instanceof Error && error.stack ? error.stack : null;
  if (IGNORED.some((re) => re.test(message) || (detail !== null && re.test(detail)))) return null;
  let page = "/";
  try {
    page = new URL(href).pathname;
  } catch {}
  return { kind, message: message.slice(0, 300) || "?", detail: detail?.slice(0, 2000) ?? null, page: page.slice(0, 200), device: userAgent.slice(0, 200) };
}

/** At most `max` reports per page load, and the same message once. */
export function reportGate(max = 5) {
  const seen = new Set<string>();
  return (r: ErrorReport) => {
    const key = `${r.kind}|${r.message}`;
    if (seen.size >= max || seen.has(key)) return false;
    seen.add(key);
    return true;
  };
}
