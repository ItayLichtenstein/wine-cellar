import { pageTitle } from "@/i18n/metadata";
import Link from "@/components/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getLocale, getT } from "@/i18n/server";
import { DemoPeek } from "@/app/demo/demo-view";
import { demoCellar } from "@/lib/demo-cellar";
import { AuthError } from "./auth-error";
import { GoogleSignInButton } from "./google-sign-in-button";
import { OpenOutside } from "./open-outside";

export const generateMetadata = pageTitle((t) => t.titles.login);

export default async function LoginPage() {
  const t = (await getT()).login;
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-12">
      <div className="flex w-full max-w-sm flex-col items-center gap-6 text-center">
        <div className="text-5xl" aria-hidden="true">🍷</div>
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold">{t.title}</h1>
          {/* Each span is one unit of meaning; lines break only between them. */}
          <p className="text-muted">
            {t.tagline.map((line, i) => (
              <span key={line}>
                {i > 0 && " "}
                <span className="inline-block">{line}</span>
              </span>
            ))}
          </p>
        </div>

        {/* Reads the URL, so it must sit behind a Suspense boundary. */}
        <Suspense fallback={null}>
          <AuthError />
        </Suspense>

        <GoogleSignInButton />
        <OpenOutside />

        <Suspense fallback={null}>
          <SamplePeek />
        </Suspense>

        <p className="text-sm text-muted">
          <span className="inline-block">{t.keep}</span>{" "}
          <span className="inline-block">{t.notShown}</span>
          {/* The two links stay together, on a line of their own. */}
          <span data-legal className="mt-1 block whitespace-nowrap">
            <Link href="/privacy" className="underline underline-offset-2">
              {t.privacy}
            </Link>
            {" · "}
            <Link href="/terms" className="underline underline-offset-2">
              {t.terms}
            </Link>
          </span>
        </p>
      </div>
    </main>
  );
}

/** What is behind the door: two shelves of the sample cellar, which opens without signing in. */
async function SamplePeek() {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  await connection(); // the year is read per request, not at build time
  const year = new Date().getFullYear();
  return (
    <Link href="/demo" aria-label={t.login.peek} className="flex w-full flex-col items-center gap-3">
      <span className="text-sm font-medium underline underline-offset-4">{t.login.peek}</span>
      <DemoPeek json={demoCellar(year, locale, t.demo.fridge)} year={year} />
    </Link>
  );
}
