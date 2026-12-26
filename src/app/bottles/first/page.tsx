import { Suspense } from "react";
import { BackLink } from "@/components/back-link";
import { PageLoading } from "@/components/page-loading";
import { pageTitle } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { FirstBottleForm } from "./first-bottle-form";

export const generateMetadata = pageTitle((t) => t.titles.addBottles);

/** The gentlest way in: one bottle, before any talk of fridges and shelves. */
export default async function FirstBottlePage() {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
      <header className="flex flex-col gap-2">
        <BackLink href="/" label={t.nav.fridge} />
        <h1 className="text-2xl font-bold">{t.firstBottle.title}</h1>
        <p className="text-muted">
          {t.firstBottle.text}
        </p>
      </header>
      <Suspense fallback={<PageLoading text={t.common.loading} />}>
        <Form />
      </Suspense>
    </main>
  );
}

async function Form() {
  await getCurrentUser(); // signed in, or off to /login
  return <FirstBottleForm />;
}
