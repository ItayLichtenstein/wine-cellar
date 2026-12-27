import { NO_NAME } from "@/lib/person-name";
import { pageTitle } from "@/i18n/metadata";
import Link from "@/components/link";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { BackLink } from "@/components/back-link";
import { ThemePicker } from "@/components/more-sheet";
import { FeedbackButton } from "@/components/feedback-sheet";
import { LanguagePicker } from "@/i18n/language-picker";
import { getEnglishSite, getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { currencyOf } from "@/lib/currency";
import { CurrencyPicker } from "./currency-picker";
import { DeleteAccount } from "./delete-account";
import { ExportButton } from "./export-button";
import { MyName } from "./my-name";
import { SignOutButton } from "./sign-out-button";

export const generateMetadata = pageTitle((t) => t.titles.settings);

/** Personal settings: my name, look, language, my data, account. */
export default async function SettingsPage() {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
      <header className="flex flex-col gap-1">
        <BackLink href="/" label={t.nav.fridge} />
        <h1 className="text-2xl font-bold">{t.settings.title}</h1>
      </header>
      <Suspense fallback={<PageLoading text={t.settings.loading} />}>
        <Settings />
      </Suspense>
    </main>
  );
}

async function Settings() {
  const supabase = await createClient();
  const [user, t, englishSite, { data: isAdmin }] = await Promise.all([getCurrentUser(), getT(), getEnglishSite(), supabase.rpc("is_app_admin")]);
  return (
    <>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t.settings.myName}</h2>
        <MyName userId={user.id} initial={user.displayName === NO_NAME ? "" : user.displayName} />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t.settings.look}</h2>
        <ThemePicker heading={false} />
      </section>
      {englishSite && user.canEdit && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{t.settings.currency}</h2>
          <CurrencyPicker cellarId={user.cellarId} initial={currencyOf(user.currency)} />
        </section>
      )}
      {/* The English address has one language. */}
      {!englishSite && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{t.settings.language}</h2>
          <LanguagePicker />
        </section>
      )}
      <section className="flex flex-col items-start gap-2">
        <h2 className="text-lg font-semibold">{t.settings.myData}</h2>
        <ExportButton cellarId={user.cellarId} />
        {user.canEdit && (
          <Link href="/import" className="rounded-full border border-muted/40 px-4 py-2 text-sm">
            {t.importer.fromSettings}
          </Link>
        )}
        <Link href="/privacy" className="text-sm text-muted underline underline-offset-2">
          {t.settings.privacy}
        </Link>
        <Link href="/terms" className="text-sm text-muted underline underline-offset-2">
          {t.settings.terms}
        </Link>
      </section>
      {/* Used once, so here rather than in the computer's side menu (user, 8 Dec). */}
      <section className="flex flex-col items-start gap-2">
        <h2 className="text-lg font-semibold">{t.settings.help}</h2>
        <div className="flex flex-wrap gap-2">
          <Link href="/guide" className="rounded-full border border-muted/40 px-4 py-2 text-sm">
            {t.more.links.guide[0]}
          </Link>
          <Link href="/install" className="rounded-full border border-muted/40 px-4 py-2 text-sm">
            {t.more.links.install[0]}
          </Link>
          <FeedbackButton />
        </div>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t.settings.account}</h2>
        <div>
          <SignOutButton />
        </div>
        <DeleteAccount cellarId={user.cellarId} />
      </section>
      {isAdmin && (
        <section className="flex flex-col items-start gap-2">
          <h2 className="text-lg font-semibold">{t.admin.title}</h2>
          <Link href="/admin" className="rounded-full border border-muted/40 px-4 py-2 text-sm">
            {t.admin.fromSettings}
          </Link>
        </section>
      )}
    </>
  );
}
