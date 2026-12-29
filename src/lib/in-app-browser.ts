/**
 * Links tapped in X, Instagram or Facebook open in a browser inside that app.
 * It does not know the Google accounts of the phone's own browser, and Google
 * may refuse to sign in there. X on the iPhone lets no link out to Safari (tried
 * on a phone, 29 Dec 2026), so the way out is a link to copy.
 */

const APP_NAMES = /FBAN|FBAV|Instagram|Twitter|LinkedInApp|Line\/|TikTok|musical_ly|Snapchat/;

export function isInAppBrowser(ua: string, referrer: string, installed: boolean): boolean {
  if (installed) return false; // our own home screen app looks the same, and has no other browser to go to
  if (APP_NAMES.test(ua)) return true;
  if (/Android/.test(ua)) return /; wv\)/.test(ua);
  if (!/iPhone|iPad|iPod/.test(ua)) return false;
  // Every real browser on the iPhone says "Safari/". From X, also by its link address.
  return !/Safari\//.test(ua) || /^https:\/\/t\.co(\/|$)/.test(referrer);
}

/** Pages whose invitation waits only in this browser's sessionStorage, and its key there (/join, /friend-invite). */
const INVITES: Record<string, string> = { "/join": "invite-token", "/friend-invite": "friend-invite-token" };

/**
 * What to copy for the other browser: the sign-in page without the error of the attempt
 * here, or the invitation's own link, since the other browser does not have it.
 */
export function addressToCopy(href: string, stored: (key: string) => string | null): string {
  const url = new URL(href);
  const next = url.searchParams.get("next") ?? "";
  const token = Object.hasOwn(INVITES, next) ? stored(INVITES[next]) : null;
  if (token && /^[0-9a-f]{64}$/.test(token)) return `${url.origin}${next}#${token}`;
  url.searchParams.delete("error");
  return url.href;
}
