import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Heebo } from "next/font/google";
import { BottomNav } from "@/components/bottom-nav";
import { UndoDrinkBar } from "@/components/undo-drink-bar";
import { ErrorReporter } from "@/components/error-reporter";
import { I18nProvider } from "@/i18n/provider";
import { getEnglishSite, getLocale, getT } from "@/i18n/server";
import { ENGLISH_HOST } from "@/lib/site";
import { splashLinks } from "@/lib/splash";
import "./globals.css";

// Heebo supports both Hebrew and Latin, so one font covers the whole UI.
const heebo = Heebo({
  variable: "--font-heebo",
  subsets: ["hebrew", "latin"],
});

// The preview a link gets in WhatsApp, iMessage and the like (Open Graph).
// Shared links land on /login first, which inherits this from the layout.
// A crawler has no language cookie, so the preview is Hebrew unless the link
// says ?lang=en (the proxy then sets the language for this very request).
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const { title, text, locale } = t.preview;
  // The picture shows the app's own screens, so each language has its own.
  const images = [{ url: t.preview.image, width: 1200, height: 630, type: "image/jpeg", alt: t.titles.app }];
  return {
    ...BASE_METADATA,
    // The English address shares its own links and picture, not the Hebrew one's.
    ...((await getEnglishSite()) && process.env.VERCEL && { metadataBase: new URL(`https://${ENGLISH_HOST}`) }),
    title: t.titles.app,
    description: text,
    openGraph: { title, description: text, siteName: t.titles.app, locale, type: "website", images },
    twitter: { card: "summary_large_image", title, description: text, images },
  };
}

const BASE_METADATA: Metadata = {
  // Absolute URLs for the preview image; Vercel sets the production host.
  metadataBase: new URL(
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000",
  ),
};

// The browser bar and the installed app's status bar match the page.
export const viewport: Viewport = {
  // The first paint's colour; public/theme.js sets it to the look actually shown
  // (Automatic follows the phone, decision 4ב).
  themeColor: "#2a0b12",
  // Without "cover" an iPhone reports no safe areas (env(...) is 0), so the
  // bottom bar sat on the rounded corners and the home bar, cut at its sides.
  viewportFit: "cover",
};

// <html> is the static shell, drawn before the language cookie is read, so it
// starts as Hebrew (the default). Everything inside waits for the cookie
// (ADR 0010): the provider gives every page its language and direction.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" suppressHydrationWarning className={`${heebo.variable} h-full antialiased`}>
      <head>
        {/* Blocking on purpose: the saved look must be set before the first paint. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme.js" />
        {/* Installing to the home screen. Written here, not in `metadata`: Next.js streams
            metadata into <body> for browsers, and an iPhone reads these only from <head>
            (it showed the Hebrew page title as the name, and a black launch screen). */}
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Wine Cellar" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        {/* The iPhone launch screen instead of black (src/lib/splash.tsx). */}
        {splashLinks().map(({ url, media }) => (
          <link key={url} rel="apple-touch-startup-image" href={url} media={media} />
        ))}
      </head>
      {/* The bottom padding keeps the last content above the fixed bottom navigation (and its safe area). */}
      <body className="min-h-full flex flex-col pb-[calc(5rem+var(--nav-safe))]">
        <Suspense fallback={null}>
          <WithLocale>
            {children}
            <ErrorReporter />
            <UndoDrinkBar />
            <BottomNav />
          </WithLocale>
        </Suspense>
      </body>
    </html>
  );
}

/** Reads the cookie (dynamic, hence inside Suspense) and hands the language down. */
async function WithLocale({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider locale={await getLocale()} englishSite={await getEnglishSite()}>
      {children}
    </I18nProvider>
  );
}
