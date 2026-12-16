"use client"; // Error boundaries must be Client Components

import { ErrorScreen } from "@/components/error-screen";
import { I18nProvider } from "@/i18n/provider";
import { dirOf, type Locale } from "@/i18n/locales";
import { isEnglishHost } from "@/lib/site";
import "./globals.css";

const reload = () => location.reload();

/**
 * The layout itself failed (a refresh reloads it too, so a dropped connection
 * can break it). Without this file Next.js shows its own English page. It
 * replaces the layout, so it brings its own <html>, styles and language.
 */
export default function GlobalError({ error }: { error: unknown }) {
  const inBrowser = typeof document !== "undefined";
  const locale: Locale = inBrowser && (isEnglishHost(location.host) || /(?:^|; )lang=en(?:;|$)/.test(document.cookie)) ? "en" : "he";
  return (
    <html lang={locale} dir={dirOf(locale)} suppressHydrationWarning className="h-full antialiased">
      <head>
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme.js" />
      </head>
      <body className="flex min-h-full flex-col">
        <I18nProvider locale={locale}>
          {/* The router broke with the layout, so retry() cannot help here: load the page again. */}
          <ErrorScreen error={error} retry={reload} />
        </I18nProvider>
      </body>
    </html>
  );
}
