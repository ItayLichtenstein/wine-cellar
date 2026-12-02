import { z } from "zod";
import { safeNextPath } from "@/lib/safe-redirect";

/**
 * Sign-in with Google's own button (Google Identity Services, redirect mode).
 * Google's screen then names our site, not the Supabase project address.
 *
 * Flow: the login page stores a random nonce and the `next` path in cookies,
 * gives Google the nonce's SHA-256, and Google posts a signed ID token back
 * to /auth/google. There we hand the token and the raw nonce to Supabase,
 * which checks the signature, the audience and that the hash matches.
 */
export const NONCE_COOKIE = "login_nonce";
export const NEXT_COOKIE = "login_next";
/** Set by Google's script; the same value comes back in the form (double-submit CSRF check). */
export const CSRF_COOKIE = "g_csrf_token";

/** SHA-256 as lowercase hex, the form Google expects for the nonce. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

const formSchema = z.object({
  credential: z.string().min(1).max(8192),
  g_csrf_token: z.string().min(1).max(512),
});

export type GoogleLogin = { credential: string; nonce: string; next: string };

/** Checks Google's post against our cookies. Null when anything is missing or does not match. */
export function readGoogleLogin(
  form: Record<string, unknown>,
  cookies: { csrf?: string; nonce?: string; next?: string },
): GoogleLogin | null {
  const parsed = formSchema.safeParse(form);
  if (!parsed.success) return null;
  if (!cookies.csrf || cookies.csrf !== parsed.data.g_csrf_token) return null;
  if (!cookies.nonce || cookies.nonce.length > 128) return null;
  return { credential: parsed.data.credential, nonce: cookies.nonce, next: safeNextPath(cookies.next) };
}
