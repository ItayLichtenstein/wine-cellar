/**
 * Finds what makes a page slow on the live site. Only slow steps are logged
 * (as warnings, easy to filter in Vercel), and a label never holds user data.
 * The instance uptime tells a cold start (a fresh server) from a slow query.
 */
export const SLOW_MS = 1000;

export function slowLine(label: string, ms: number, uptimeSec: number): string | null {
  return ms >= SLOW_MS ? `[slow] ${label} ${Math.round(ms)}ms (server up ${Math.round(uptimeSec)}s)` : null;
}

function uptime(): number {
  return typeof process !== "undefined" && typeof process.uptime === "function" ? process.uptime() : -1;
}

/** Awaits `work`, and logs it if it took SLOW_MS or more. */
export async function timed<T>(label: string, work: PromiseLike<T>): Promise<T> {
  const start = performance.now();
  try {
    return await work;
  } finally {
    const line = slowLine(label, performance.now() - start, uptime());
    if (line) console.warn(line);
  }
}

let seen = false;
/** Logs once per server instance how long after it started the first page began: a long gap is a slow cold start. */
export function noteFirstRequest(label: string): void {
  if (seen) return;
  seen = true;
  console.warn(`[first] ${label} began ${uptime().toFixed(1)}s after the server started`);
}
