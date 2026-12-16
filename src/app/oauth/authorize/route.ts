import { consentPathFrom } from "@/lib/oauth-start";
import { isEnglishHost } from "@/lib/site";
import { supabaseUrl } from "@/lib/supabase/env";

/**
 * The first step of connecting an AI on the English address. Supabase checks
 * the request (client, redirect address, PKCE) and answers with a redirect to
 * the consent page on the main address. We ask it from here and open the same
 * consent page on this address instead, where the person is signed in and the
 * page is in English. Nothing is approved here. On any other answer the
 * browser goes to Supabase itself, as on the main address.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const direct = `${supabaseUrl}/auth/v1/oauth/authorize${url.search}`;
  if (!isEnglishHost(request.headers.get("host"))) return Response.redirect(direct, 302);
  const answer = await fetch(direct, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const path = consentPathFrom(answer?.headers.get("location") ?? null);
  return new Response(null, { status: 302, headers: { Location: path ?? direct, "Cache-Control": "no-store" } });
}
