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
import { noteFirstRequest, timed } from "@/lib/timing";
import { AiCard } from "./ai-card";
import { CellarView } from "./cellar-view";
import { LabelThumbBackfill } from "./label-thumb-backfill";
import { FirstSteps } from "./first-steps";
import { InstallHint } from "./install-hint";
import { LaterReminder } from "./later-reminder";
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

async function Header() {
  const [user, supabase, t, locale, jar] = await Promise.all([timed("home user", getCurrentUser()), createClient(), getT(), getLocale(), cookies()]);
  // First visit: the guide comes before anything else.
  if (shouldOpenGuide(user.onboarded, jar.get(GUIDE_SEEN_COOKIE)?.value)) redirect("/guide?first=1");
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
        <p className="text-sm text-muted">{t.home.hello(user.displayName)}</p>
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
  return <NamePrompt userId={user.id} initial={user.displayName === "משתמש חדש" ? "" : user.displayName} newCellarId={askCurrency ? user.cellarId : undefined} />;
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
    // up itself, from a photo or its model (user, 5 Dec 2026).
    const ai = user.canEdit && <AiCard connected={connected} pendingDrafts={drafts} nearlyEmpty />;
    return loose.length > 0 ? (
      // The "connect an AI" invitation waits for the next step: after a first bottle, one offer is enough.
      <CurrencyProvider symbol={user.currency}>
        <NoFridgeYet loose={loose} canEdit={user.canEdit} ai={(connected.length > 0 || drafts > 0) && ai} />
        {/* The first bottle is what they came to see; the name waits below it. */}
        <NameCard />
      </CurrencyProvider>
    ) : (
      <>
        <NameCard />
        <NothingYet canEdit={user.canEdit} ai={ai} />
      </>
    );
  }

  const stored = fridges.flatMap((f) => f.shelves.flatMap((s) => s.zones.flatMap((z) => z.bottles)));
  const unplaced = loose.filter((b) => b.status === "unplaced").length;
  const inTransit = loose.length - unplaced;

  const empty = stored.length + loose.length === 0;
  // Bottles waiting beside an empty fridge: putting them in comes first, every other card after.
  const placing = user.canEdit && stored.length === 0 && unplaced > 0;
  const ai = user.canEdit && !(placing && connected.length === 0 && drafts === 0) && <AiCard connected={connected} pendingDrafts={drafts} nearlyEmpty={stored.length + loose.length < 6} />;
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
      {!placing && <NameCard />}
      {!empty && countAndAdd}

      {user.canEdit && !placing && user.firstSteps !== "closed" && (
        <FirstSteps userId={user.id} initial={user.firstSteps} done={{ bottle: all.length > 0, people: await hasPeople(user.cellarId) }} />
      )}

      {/* The AI comes before the fridge, so people see what they can ask it
          (user, 16 Dec 2026: below the fridge nobody noticed it). */}
      {ai}
      {empty && countAndAdd}

      <CurrencyProvider symbol={user.currency}>
        <CellarView fridges={fridges} loose={loose} drinkNow={drinkNow(all)} canEdit={user.canEdit} openFridge={openFridge} />
      </CurrencyProvider>
      {user.canEdit && !empty && all.length <= NEW_CELLAR && <InstallHint />}
      {user.canEdit && <LabelThumbBackfill cellarId={user.cellarId} />}
    </section>
  );
}

/** Up to this many bottles the cellar is new, and worth the "add to home screen" hint. */
const NEW_CELLAR = 12;

async function NothingYet({ canEdit, ai }: { canEdit: boolean; ai: React.ReactNode }) {
  const t = await getT();
  return (
    <>
      <section className="flex flex-col items-center gap-4 rounded-2xl bg-surface p-8 text-center shadow-sm">
        <span className="text-accent">
          <LineIcon name="glass" className="size-10" strokeWidth={1.4} />
        </span>
        <h2 className="text-xl font-semibold">{t.home.nothingTitle}</h2>
        <p className="text-muted">
          {t.home.nothingText}
        </p>
        {canEdit && (
          <>
            <Link href="/bottles/first" className="rounded-full bg-accent px-5 py-3 font-medium text-on-accent">
              {t.home.firstBottle}
            </Link>
            <Link href="/fridges/new" className="rounded-full border border-muted/40 px-5 py-3 text-sm font-medium">
              {t.home.setUpFirst}
            </Link>
          </>
        )}
        <Link href="/guide" className="text-sm text-muted underline underline-offset-2">
          {t.home.guideLink}
        </Link>
      </section>
      {ai}
      {canEdit && <LaterReminder />}
    </>
  );
}

/** Bottles, and no fridge: they are a plain list, and the fridge is an offer. */
async function NoFridgeYet({ loose, canEdit, ai }: { loose: LooseBottle[]; canEdit: boolean; ai: React.ReactNode }) {
  const t = await getT();
  return (
    <section className="flex flex-col gap-6">
      <CellarView fridges={[]} loose={loose} drinkNow={[]} canEdit={canEdit} />
      {canEdit && (
        <>
          <Link href="/bottles/first" className="self-start rounded-full bg-accent px-4 py-2 text-sm font-medium text-on-accent">
            {t.home.anotherBottle}
          </Link>
          <Link href="/fridges/new" className="flex items-center gap-3 rounded-xl border border-accent/30 bg-surface p-4 shadow-sm hover:border-accent">
            <span className="text-accent">
              <LineIcon name="fridge" className="size-7" />
            </span>
            <span className="flex flex-1 flex-col">
              <span className="font-medium">{t.home.arrange[0]}</span>
              <span className="text-sm text-balance text-muted">{t.home.arrange[1]}</span>
            </span>
            <span className="text-accent" aria-hidden="true">
              {t.common.forward}
            </span>
          </Link>
          {ai}
          <InstallHint />
        </>
      )}
    </section>
  );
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
