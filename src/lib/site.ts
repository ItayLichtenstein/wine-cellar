/**
 * The same code answers on two addresses (ADR 0021): the Hebrew one, with a
 * language picker, and an English-only one for people abroad. Which one it
 * is depends only on the host of the request.
 */
export const ENGLISH_HOST = "wine-cellar-app-en.vercel.app";

// "en.localhost" is the English site on a developer's computer.
const ENGLISH_HOSTS = [ENGLISH_HOST, "en.localhost"];

/** `host` as in the Host header, with or without a port. */
export function isEnglishHost(host: string | null | undefined): boolean {
  return ENGLISH_HOSTS.includes((host ?? "").split(":")[0].toLowerCase());
}
