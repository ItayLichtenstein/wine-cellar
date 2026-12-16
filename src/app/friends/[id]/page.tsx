import { CurrencyProvider } from "@/components/currency";
import { pageTitle } from "@/i18n/metadata";
import Link from "@/components/link";
import { NotFoundView } from "@/components/not-found-view";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { BottleList } from "@/app/bottles/bottle-list";
import { CellarView } from "@/app/cellar-view";
import { FriendsPicker } from "@/components/friends-picker";
import { getLocale, getT } from "@/i18n/server";
import { drinkNow } from "@/lib/bottle-list";
import { getCellarCurrency, getFriendList } from "@/lib/friend-list";
import { getCellarBottles, getFridges, getLooseBottles } from "@/lib/fridges";
import { FriendViews } from "./friend-views";

export const generateMetadata = pageTitle((t) => t.titles.friendCellar);

export default async function FriendCellarPage({ params }: PageProps<"/friends/[id]">) {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-xl lg:max-w-3xl flex-1 flex-col gap-6 px-4 py-8">
      <Suspense fallback={<PageLoading text={t.common.loading} />}>
        <FriendCellar params={params} />
      </Suspense>
    </main>
  );
}

/**
 * A friend's cellar, read-only. The same loaders as my own fridge, with the
 * friend's cellar id; RLS decides what comes back (prices only if shared).
 * The way back to my own fridge is a clear button, not a small "up" link:
 * a tester got lost here and could not find her own fridge again.
 */
async function FriendCellar({ params }: { params: PageProps<"/friends/[id]">["params"] }) {
  const { id } = await params;
  const [friends, t, locale] = await Promise.all([getFriendList(), getT(), getLocale()]);
  const friend = friends.find((f) => f.id === id);
  if (!friend) return <NotFoundView />;

  const [fridges, loose, all, currency] = await Promise.all([getFridges(id), getLooseBottles(id), getCellarBottles(id, undefined, locale), getCellarCurrency(id)]);
  const stored = fridges.flatMap((f) => f.shelves.flatMap((s) => s.zones.flatMap((z) => z.bottles))).length;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/" className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-on-accent">
          <span aria-hidden="true" className="inline-block ltr:-scale-x-100">→</span> {t.friends.toMine}
        </Link>
        {friends.length > 1 && <FriendsPicker friends={friends} currentId={id} />}
      </div>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold" dir={locale === "en" ? "ltr" : "auto"}>
          {friend.title}
        </h1>
        {/* No bottles: "0 bottles", and a hint about tapping one, say nothing. */}
        {all.length > 0 && (
          <p className="text-sm text-muted">
            <span className="inline-block">
              {t.home.inFridge(stored, fridges.length)} · {t.friends.viewOnly}
            </span>{" "}
            <span className="inline-block">({t.friends.tapToWish})</span>
          </p>
        )}
      </header>
      {fridges.length === 0 ? (
        <p className="text-muted">{t.friends.noFridge}</p>
      ) : (
        <CurrencyProvider symbol={currency}>
          <FriendViews
            fridge={<CellarView fridges={fridges} loose={loose} drinkNow={drinkNow(all)} canEdit={false} />}
            list={<BottleList bottles={all} />}
          />
        </CurrencyProvider>
      )}
    </>
  );
}
