import { pageTitle } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import Link from "@/components/link";
import { HistoryList } from "./history-list";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { BackLink } from "@/components/back-link";
import { getCurrentUser } from "@/lib/auth";
import { getHistory } from "@/lib/fridges";

export const generateMetadata = pageTitle((t) => t.titles.history);

export default async function HistoryPage() {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-xl lg:max-w-3xl flex-1 flex-col gap-4 px-4 py-8">
      <header className="flex flex-col gap-1">
        <BackLink href="/" label={t.nav.fridge} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">{t.history.title}</h1>
          <Suspense fallback={null}>
            <AddOutside />
          </Suspense>
        </div>
        <p className="text-sm text-muted">
          <span className="inline-block">{t.history.intro[0]}</span>{" "}
          <span className="inline-block">{t.history.intro[1]}</span>
        </p>
      </header>
      <Suspense fallback={<PageLoading text={t.common.loading} />}>
        <History />
      </Suspense>
    </main>
  );
}

async function AddOutside() {
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  if (!user.canEdit) return null;
  return (
    <Link href="/history/new" className="rounded-full border border-muted/40 px-4 py-2 text-sm">
      {t.history.addRating}
    </Link>
  );
}

async function History() {
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  const entries = await getHistory(user.cellarId);
  return <HistoryList entries={entries} canEdit={user.canEdit} empty={t.history.empty} />;
}
