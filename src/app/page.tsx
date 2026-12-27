import { NO_NAME, personName } from "@/lib/person-name";
import { CurrencyProvider } from "@/components/currency";
import Link from "@/components/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { getEnglishSite, getLocale, getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { drinkNow } from "@/lib/bottle-list";
import { cellarTitle } from "@/lib/cellar-title";
import { getConnectedAis } from "@/lib/ai-grants";
import { GUIDE_SEEN_COOKIE, shouldOpenGuide } from "@/lib/guide-first";
import { getFriendList } from "@/lib/friend-list";
import { FriendsPicker } from "@/components/friends-picker";
import { createClient } from "@/lib/supabase/server";
import { getCellarBottles, getFridges, getLooseBottles, type LooseBottle } from "@/lib/fridges";
import { LineIcon } from "@/components/line-icon";
import { StartWays } from "@/components/start-ways";
import { noteFirstRequest, timed } from "@/lib/timing";
import { AiCard } from "./ai-card";
import { CellarView } from "./cellar-view";
import { LabelThumbBackfill } from "./label-thumb-backfill";
import { FirstSteps } from "./first-steps";
import { InstallHint } from "./install-hint";
import { LaterReminder } from "./later-reminder";
import { MoreWays } from "./more-ways";
import { NamePrompt } from "./name-prompt";

export default async function Home({ searchParams }: { searchParams: Promise<{ fridge?: string }> }) {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-xl lg:max-w-3xl flex-1 flex-col gap-6 px-4 py-8">
      {/* Everything personal reads the session, so it streams in behind Suspense. */}
      <Suspense fallback={<PageLoading text={t.common.loading} />}>
        <Header />
        <Fridges searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function isEmpty(cellarId: string): Promise<boolean> {
  const supabase = await createClient();
  const [fridges, bottles] = await Promise.all([
    supabase.from("fridges").select("id", { count: "exact", head: true }).eq("cellar_id", cellarId),
    supabase.from("bottles").select("id", { count: "exact", head: true }).eq("cellar_id", cellarId),
  ]);
  return fridges.count === 0 && bottles.count === 0;
}

async function Header() {
  const [user, supabase, t, locale, jar] = await Promise.all([timed("home user", getCurrentUser()), createClient(), getT(), getLocale(), cookies()]);
  // First visit: the ways to start come before anything else, unless there is
  // something to see already (an invited partner joins a full cellar).
  if (shouldOpenGuide(user.onboarded, jar.get(GUIDE_SEEN_COOKIE)?.value) && (await isEmpty(user.cellarId))) redirect("/guide?first=1");
  // All three at once: each is a round trip to Supabase (100–300ms on the live site).
  const [{ data: members }, { data: cellar }, friends] = await Promise.all([
    // Full members only, in joining order.
    timed(
      "home members",
      supabase.from("cellar_members").select("role, profiles(display_name)").eq("cellar_id", user.cellarId).eq("role", "member").order("joined_at"),
    ),
    timed("home cellar name", supabase.from("cellars").select("custom_name").eq("id", user.cellarId).maybeSingle()),
    timed("home friends", getFriendList()),
  ]);
  const names = (members ?? []).map((m) => m.profiles?.display_name ?? "");
  return (
    <header>
      {/* Hebrew: the title follows its own text (a custom name may be English).
          English: "<name>'s cellar" must read left to right even with a Hebrew name. */}
      <h1 className="text-2xl font-bold" dir={locale === "en" ? "ltr" : "auto"}>
        {cellarTitle(names, cellar?.custom_name, locale)}
      </h1>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{t.home.hello(personName(user.displayName, locale))}</p>
        {/* Friends' fridges one tap away (before: More → Sharing, mid-page). */}
        <FriendsPicker friends={friends} />
      </div>
    </header>
  );
}

/** "What should we call you?", until it is answered. */
async function NameCard() {
  const user = await getCurrentUser();
  if (user.onboarded) return null;
  // The English address: a new cellar picks its currency with the name.
  // A cellar that already has prices (someone joined a family) keeps its own.
  const askCurrency = (await getEnglishSite()) && (await needsCurrency(user.cellarId));
  return <NamePrompt userId={user.id} initial={user.displayName === NO_NAME ? "" : user.displayName} newCellarId={askCurrency ? user.cellarId : undefined} />;
}

/** Nobody picked a currency, and no bottle has a price yet (a first bottle comes without one). */
async function needsCurrency(cellarId: string): Promise<boolean> {
  const supabase = await createClient();
  const [{ count }, { data: cellar }] = await Promise.all([
    supabase.from("bottle_prices").select("bottle_id", { count: "exact", head: true }).eq("cellar_id", cellarId),
    supabase.from("cellars").select("currency").eq("id", cellarId).maybeSingle(),
  ]);
  return count === 0 && cellar?.currency === null;
}

/** `?fridge=<id>` opens on that fridge (after one is set up or edited). */
async function Fridges({ searchParams }: { searchParams: Promise<{ fridge?: string }> }) {
  const { fridge: openFridge } = await searchParams;
  noteFirstRequest("home");
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  const [fridges, loose, all, drafts, ais] = await Promise.all([
    timed("home fridges", getFridges(user.cellarId)),
    timed("home loose", getLooseBottles(user.cellarId)),
    timed("home bottles", getCellarBottles(user.cellarId)),
    timed("home drafts", countPendingDrafts(user.cellarId, user.canEdit)),
    user.canEdit ? timed("home ais", getConnectedAis()) : [],
  ]);
  // Every one of the three assistants the user connected, once each (any other MCP client has no chat link).
  const connected = [...new Set(ais.flatMap((a) => (a.key ? [a.key] : [])))];

  if (fridges.length === 0) {
    // The AI is offered before there is a fridge too: it can set the fridge
    // up itself, from a photo or its model (user, 5 Dec 2026). Not connected
    // yet: one of the ways to start, then one of the small buttons (MoreWays).
    const ai = user.canEdit && (connected.length > 0 || drafts > 0) && <AiCard connected={connected} pendingDrafts={drafts} nearlyEmpty />;
    return loose.length > 0 ? (
      <CurrencyProvider symbol={user.currency}>
        <NoFridgeYet loose={loose} canEdit={user.canEdit} ai={ai} offerAi={connected.length === 0} />
        {/* The first bottle is what they came to see; the name waits below it. */}
        <NameCard />
      </CurrencyProvider>
    ) : (
      <>
        {ai}
        <NothingYet canEdit={user.canEdit} offerAi={connected.length === 0} />
        <NameCard />
      </>
    );
  }

  const stored = fridges.flatMap((f) => f.shelves.flatMap((s) => s.zones.flatMap((z) => z.bottles)));
  const unplaced = loose.filter((b) => b.status === "unplaced").length;
  const inTransit = loose.length - unplaced;

  const empty = stored.length + loose.length === 0;
  // A new cellar with bottles outside the fridge: putting them in comes first,
  // and stays in the same place on the page until the last one is in.
  const placing = user.canEdit && unplaced > 0 && all.length <= NEW_CELLAR;
  const ai = user.canEdit && !(placing && connected.length === 0 && drafts === 0) && <AiCard connected={connected} pendingDrafts={drafts} nearlyEmpty={stored.length + loose.length < 6} />;
  // What a new cellar is still offered, in small buttons that do not go away.
  const moreWays = user.canEdit && all.length <= NEW_CELLAR && <MoreWays ai={connected.length === 0} aiCard={!placing} />;
  const nameFirst = await getEnglishSite();
  const countAndAdd = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted">
        {stored.length === 0 ? t.home.fridgeEmpty : t.home.inFridge(stored.length, fridges.length)}
        {unplaced > 0 && ` · ${t.home.outside(unplaced)}`}
        {inTransit > 0 && ` · ${t.home.onTheWay(inTransit)}`}
      </p>
      {user.canEdit && (
        <Link href="/bottles/new" className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-on-accent">
          {t.home.addBottles}
        </Link>
      )}
    </div>
  );

  return (
    <section className="flex flex-col gap-6">
      {/* The English address asks for the currency with the name, before prices are typed. */}
      {nameFirst && <NameCard />}
      {countAndAdd}
      {/* The AI comes before the fridge, so people see what they can ask it
          (user, 16 Dec 2026: below the fridge nobody noticed it). */}
      {ai}
      {moreWays}

      <CurrencyProvider symbol={user.currency}>
        <CellarView fridges={fridges} loose={loose} drinkNow={drinkNow(all)} canEdit={user.canEdit} openFridge={openFridge} waitingFirst={placing} />
      </CurrencyProvider>

      {/* Below the fridge: a fridge just set up must be on the screen (Dec 2026). */}
      {user.canEdit && !placing && user.firstSteps !== "closed" && (
        <FirstSteps userId={user.id} initial={user.firstSteps} done={{ bottle: all.length > 0 || (await hadBottles(user.cellarId)), people: await hasPeople(user.cellarId) }} />
      )}
      {!nameFirst && <NameCard />}
      {user.canEdit && !empty && all.length <= NEW_CELLAR && <InstallHint />}
      {user.canEdit && <LabelThumbBackfill cellarId={user.cellarId} />}
    </section>
  );
}

/** Up to this many bottles the cellar is new: worth the "add to home screen" hint and the ways to go on. */
const NEW_CELLAR = 12;

/** An empty cellar: the same ways to start as on the welcome page, for as long as it is empty. */
async function NothingYet({ canEdit, offerAi }: { canEdit: boolean; offerAi: boolean }) {
  const t = await getT();
  if (!canEdit) return <p className="text-muted">{t.list.empty}</p>;
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{t.home.startTitle}</h2>
      <StartWays ai={offerAi} />
      <MoreWays ai={false} noFridge />
      <LaterReminder />
    </section>
  );
}

/** Bottles, and no fridge: they are a plain list, and the fridge is an offer. */
async function NoFridgeYet({ loose, canEdit, ai, offerAi }: { loose: LooseBottle[]; canEdit: boolean; ai: React.ReactNode; offerAi: boolean }) {
  const t = await getT();
  return (
    <section className="flex flex-col gap-6">
      {/* The main offer until there is a fridge, also after a first bottle (user, 27 Dec 2026). */}
      {canEdit && (
        <Link href="/fridges/new" className="flex items-center gap-3 rounded-xl border border-accent bg-accent p-4 text-on-accent shadow-sm">
          <LineIcon name="fridge" className="size-7 shrink-0" />
          <span className="flex flex-1 flex-col">
            <span className="font-medium">{t.home.arrange[0]}</span>
            <span className="text-sm text-balance opacity-80">{t.home.arrange[1]}</span>
          </span>
          <span aria-hidden="true">{t.common.forward}</span>
        </Link>
      )}
      <CellarView fridges={[]} loose={loose} drinkNow={[]} canEdit={canEdit} />
      {canEdit && (
        <>
          <Link href="/bottles/first" className="self-start rounded-full border border-muted/40 px-4 py-2 text-sm font-medium">
            {t.home.anotherBottle}
          </Link>
          {ai}
          <MoreWays ai={offerAi} noFridge />
          <InstallHint />
        </>
      )}
    </section>
  );
}

/** A bottle was here once, also when all of them were drunk since. */
async function hadBottles(cellarId: string): Promise<boolean> {
  const supabase = await createClient();
  const { count } = await supabase.from("bottles").select("id", { count: "exact", head: true }).eq("cellar_id", cellarId);
  return (count ?? 0) > 0;
}

/** Someone to share with yet: a household partner or a friend. */
async function hasPeople(cellarId: string): Promise<boolean> {
  const supabase = await createClient();
  const [{ count }, friends] = await Promise.all([
    supabase.from("cellar_members").select("user_id", { count: "exact", head: true }).eq("cellar_id", cellarId),
    getFriendList(),
  ]);
  return (count ?? 0) > 1 || friends.length > 0;
}

/** Drafts are for editors only (RLS too), so viewers skip the query. */
async function countPendingDrafts(cellarId: string, canEdit: boolean): Promise<number> {
  if (!canEdit) return 0;
  const supabase = await createClient();
  const { count } = await supabase
    .from("drafts")
    .select("id", { count: "exact", head: true })
    .eq("cellar_id", cellarId)
    .eq("status", "pending");
  return count ?? 0;
}
