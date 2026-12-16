"use client";

import { createContext, useContext, useEffect } from "react";
import { dictionaries, type Dictionary } from "./dictionaries";
import { dirOf, type Locale } from "./locales";

const LocaleContext = createContext<Locale>("he");
const EnglishSiteContext = createContext(false);

/**
 * Gives Client Components the language (like a value every component can
 * read without passing it down). It also sets the writing direction: on a
 * wrapper right away, and on <html> once the page is running.
 */
export function I18nProvider({ locale, englishSite = false, children }: { locale: Locale; englishSite?: boolean; children: React.ReactNode }) {
  // <html> is drawn before the cookie is read (it is part of the static
  // shell), so it starts as Hebrew; this corrects it for English. The
  // wrapper below already has the right direction, so nothing jumps.
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dirOf(locale);
  }, [locale]);
  return (
    <LocaleContext value={locale}>
      <EnglishSiteContext value={englishSite}>
        {/* display: contents – no box of its own, the page layout is unchanged. */}
        <div lang={locale} dir={dirOf(locale)} data-site={englishSite ? "en" : undefined} className="contents">
          {children}
        </div>
      </EnglishSiteContext>
    </LocaleContext>
  );
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

/** True on the English-only address, which hides what only concerns Israel (kosher). */
export function useEnglishSite(): boolean {
  return useContext(EnglishSiteContext);
}

/** The texts for a Client Component: `const t = useT(); t.nav.fridge`. */
export function useT(): Dictionary {
  return dictionaries[useLocale()];
}
