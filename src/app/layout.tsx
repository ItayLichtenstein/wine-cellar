import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Heebo } from "next/font/google";
import { BottomNav } from "@/components/bottom-nav";
import { UndoDrinkBar } from "@/components/undo-drink-bar";
import { I18nProvider } from "@/i18n/provider";
import { getLocale, getT } from "@/i18n/server";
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
  return {
    ...BASE_METADATA,
    title: t.titles.app,
    description: text,
    openGraph: { title, description: text, siteName: t.titles.app, locale, type: "website" },
    twitter: { card: "summary_large_image", title, description: text },
    // startupImage: the iPhone launch screen instead of black (src/lib/splash.tsx).
    appleWebApp: { capable: true, title: "Wine Cellar", statusBarStyle: "default", startupImage: splashLinks() },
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
  themeColor: "#2a0b12", // the dark theme is the default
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
      </head>
      {/* pb-20 keeps the last content above the fixed bottom navigation. */}
      <body className="min-h-full flex flex-col pb-20">
        <Suspense fallback={null}>
          <WithLocale>
            {children}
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
  return <I18nProvider locale={await getLocale()}>{children}</I18nProvider>;
}
