import { isEnglishHost } from "@/lib/site";
import { supabaseUrl } from "@/lib/supabase/env";

/**
 * Some MCP clients look for the authorization server's metadata on the
 * resource's own origin. We pass on Supabase's document unchanged (its
 * endpoints still point to Supabase), so those clients find it too.
 * On the English address only the first step is ours (see oauth/authorize).
 */
export async function GET(request: Request) {
  const res = await fetch(`${supabaseUrl}/auth/v1/.well-known/oauth-authorization-server`, { cache: "no-store" });
  if (!res.ok) return new Response("Not available", { status: 502 });
  const metadata = await res.json();
  const host = request.headers.get("host");
  if (!isEnglishHost(host)) return Response.json(metadata);
  const origin = `${new URL(request.url).protocol}//${host}`;
  return Response.json({ ...metadata, issuer: origin, authorization_endpoint: `${origin}/oauth/authorize` });
}
