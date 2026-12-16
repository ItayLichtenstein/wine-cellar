/**
 * Where the browser goes when an AI asks to connect through the English
 * address (ADR 0021). Supabase always sends people to the consent page on the
 * main address; `location` is that answer, and only the authorization id in it
 * is used. Anything else (an error) gives null.
 */
export function consentPathFrom(location: string | null): string | null {
  if (!location) return null;
  let url: URL;
  try {
    url = new URL(location);
  } catch {
    return null;
  }
  const id = url.searchParams.get("authorization_id");
  if (url.pathname !== "/oauth/consent" || !id || !/^[\w-]{1,100}$/.test(id)) return null;
  return `/oauth/consent?authorization_id=${id}`;
}
