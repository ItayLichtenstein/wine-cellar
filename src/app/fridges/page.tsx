import { brandName } from "@/lib/brand-name";
import { getLocale, getT } from "@/i18n/server";
import { pageTitle } from "@/i18n/metadata";
import Link from "@/components/link";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { BackLink } from "@/components/back-link";
import { getCurrentUser } from "@/lib/auth";
import { bottlesIn, fridgeCapacity } from "@/lib/fridge-layout";
import { getFridges } from "@/lib/fridges";
import { FridgeList } from "./fridge-list";

export const generateMetadata = pageTitle((t) => t.titles.fridges);

/** Every fridge in the cellar: order, edit, add. Part of the fridge tab. */
export default async function FridgesPage() {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-8">
      <header className="flex flex-col gap-1">
        <BackLink href="/" label={t.nav.fridge} />
        <h1 className="text-2xl font-bold">{t.fridgeSetup.listTitle}</h1>
      </header>
      <Suspense fallback={<PageLoading text={t.common.loading} />}>
        <Fridges />
      </Suspense>
    </main>
  );
}

async function Fridges() {
  const [user, t, locale] = await Promise.all([getCurrentUser(), getT(), getLocale()]);
  const f = t.fridgeSetup;
  const fridges = await getFridges(user.cellarId, undefined, { thumbs: false }); // names and counts only
  return (
    <section className="flex flex-col gap-2">
      {fridges.length === 0 && <p className="text-muted">{f.none}</p>}
      {fridges.length > 0 && (
        <FridgeList
          key={fridges.map((f) => f.id).join()} // a new fridge resets the local order
          canEdit={user.canEdit}
          fridges={fridges.map((fr) => ({
            id: fr.id,
            name: fr.name,
            details: [[fr.brand && brandName(fr.brand, locale), fr.model].filter(Boolean).join(" "), t.cellar.placesTaken(bottlesIn(fr.shelves), fridgeCapacity(fr.shelves))].filter(Boolean).join(" · "),
          }))}
        />
      )}
      {user.canEdit && (
        <Link href="/fridges/new" className={`self-start rounded-full px-4 py-2 text-sm ${fridges.length === 0 ? "bg-accent font-medium text-on-accent" : "border border-muted/40"}`}>
          {f.add}
        </Link>
      )}
    </section>
  );
}
