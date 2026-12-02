import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { CSRF_COOKIE, NEXT_COOKIE, NONCE_COOKIE, readGoogleLogin } from "@/lib/google-login";

/**
 * Google posts the signed ID token here (Google Identity Services, redirect
 * mode). Supabase verifies it and starts the session (cookies); see
 * src/lib/google-login.ts for the whole flow.
 */
export async function POST(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const form = Object.fromEntries(await request.formData());
  const login = readGoogleLogin(form, {
    csrf: request.cookies.get(CSRF_COOKIE)?.value,
    nonce: request.cookies.get(NONCE_COOKIE)?.value,
    next: request.cookies.get(NEXT_COOKIE)?.value,
  });

  let target = "/login?error=auth";
  if (login) {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: login.credential, nonce: login.nonce });
    if (!error) target = login.next;
  }

  // 303: the browser follows with a GET, not a second POST.
  const response = NextResponse.redirect(new URL(target, origin), 303);
  response.cookies.delete(NONCE_COOKIE);
  response.cookies.delete(NEXT_COOKIE);
  return response;
}
