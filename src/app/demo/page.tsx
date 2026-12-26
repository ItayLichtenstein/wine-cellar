import { connection } from "next/server";
import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { PageLoading } from "@/components/page-loading";
import { pageTitle } from "@/i18n/metadata";
import { getLocale, getT } from "@/i18n/server";
import { cellarTitle } from "@/lib/cellar-title";
import { demoCellar } from "@/lib/demo-cellar";
import { DEMO_CREDITS, LICENSE_URLS } from "@/lib/demo-credits";
import { DemoView } from "./demo-view";
import { DemoStart } from "./demo-start";

export const generateMetadata = pageTitle((t) => t.titles.demo);

/** A cellar to look around in before signing in: the real screens, sample bottles. */
export default async function DemoPage() {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
      <Suspense fallback={<PageLoading text={t.common.loading} />}>
        <Demo />
      </Suspense>
    </main>
  );
}

async function Demo() {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  await connection(); // the year is read per request, not at build time
  const year = new Date().getFullYear();
  const json = demoCellar(year, locale, t.demo.fridge);
  return (
    <>
      <header className="flex flex-col gap-1">
        {/* Home, which is the sign-in page for whoever is signed out. */}
        <BackLink href="/" label={t.demo.back} />
        <h1 className="text-2xl font-bold">{cellarTitle(json.names, null, locale)}</h1>
        <p className="text-sm text-muted">
          {t.demo.text}
        </p>
      </header>
      <DemoView json={json} year={year} />
      <Credits title={t.demo.credits} note={t.demo.creditsNote} />
      <DemoStart text={t.demo.start} />
    </>
  );
}

/** The photos' licenses ask for this next to them; folded, since few will look. */
function Credits({ title, note }: { title: string; note: string }) {
  return (
    <details className="text-xs text-muted">
      <summary className="cursor-pointer">{title}</summary>
      <p className="mt-2">{note}</p>
      <ul dir="ltr" className="mt-2 flex flex-col gap-1 text-left">
        {DEMO_CREDITS.map((c) => (
          <li key={c.photo}>
            <a href={c.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
              {c.title}
            </a>
            {`, ${c.author}, `}
            {LICENSE_URLS[c.license] ? (
              <a href={LICENSE_URLS[c.license]} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                {c.license}
              </a>
            ) : (
              c.license
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
