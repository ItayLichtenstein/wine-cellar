import { cookies, headers } from "next/headers";
import { cache } from "react";
import { isEnglishHost } from "@/lib/site";
import { dictionaries } from "./dictionaries";
import { LOCALE_COOKIE, toLocale, type Locale } from "./locales";

/** True on the English-only address (src/lib/site.ts). Dynamic, like getLocale. */
export const getEnglishSite = cache(async (): Promise<boolean> => isEnglishHost((await headers()).get("host")));

/**
 * The visitor's language: always English on the English address, else from the `lang` cookie. Reading a cookie makes the
 * caller dynamic, so it must run inside <Suspense> (Cache Components).
 * cache(): read once per request, however many components ask.
 */
export const getLocale = cache(async (): Promise<Locale> => {
  if (await getEnglishSite()) return "en";
  const jar = await cookies();
  return toLocale(jar.get(LOCALE_COOKIE)?.value);
});

/** The texts for a Server Component: `const t = await getT(); t.nav.fridge`. */
export async function getT() {
  return dictionaries[await getLocale()];
}
