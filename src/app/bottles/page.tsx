import { CurrencyProvider } from "@/components/currency";
import { pageTitle } from "@/i18n/metadata";
import { getLocale, getT } from "@/i18n/server";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { getCurrentUser } from "@/lib/auth";
import { getCellarBottles } from "@/lib/fridges";
import { FirstBottleLink } from "@/components/first-bottle-link";
import { BottleList } from "./bottle-list";

export const generateMetadata = pageTitle((t) => t.titles.list);

export default async function BottlesPage() {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-xl lg:max-w-3xl flex-1 flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-bold">{t.list.title}</h1>
      <Suspense fallback={<PageLoading text={t.common.loading} />}>
        <ListWithData />
      </Suspense>
    </main>
  );
}

async function ListWithData() {
  const [{ cellarId, currency }, locale] = await Promise.all([getCurrentUser(), getLocale()]);
  const bottles = await getCellarBottles(cellarId, undefined, locale);
  return (
    <CurrencyProvider symbol={currency}>
      <BottleList bottles={bottles} />
      {bottles.length === 0 && <FirstBottleLink />}
    </CurrencyProvider>
  );
}
