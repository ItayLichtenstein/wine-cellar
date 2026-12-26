export type Platform = "ios" | "android" | "other";

/** Which phone this is. In the browser only: the server can't know. */
export function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac, but a Mac has no touch screen.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "other";
}

/** Opened from the home screen, as an app. */
export function isInstalled(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches;
}
