import { Suspense } from "react";
import { FirstBottleLink } from "@/components/first-bottle-link";
import { PageLoading } from "@/components/page-loading";
import { pageTitle } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { BackLink } from "@/components/back-link";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LabelPhoto } from "@/app/bottle/label-photo";
import { LABEL_BUCKET } from "@/lib/label-image";
import { Suggestion } from "./suggestion";

export const generateMetadata = pageTitle((t) => t.titles.labels);

/**
 * Label photos in one place: every wine in the cellar without a photo (one
 * tap each to take it), then the photos an AI found on the web, so the user
 * can replace one that doesn't look right with their own.
 */
export default async function LabelsPage() {
  const t = await getT();
  return (
    <main className="mx-auto flex w-full max-w-xl lg:max-w-3xl flex-1 flex-col gap-4 px-4 py-6">
      <BackLink href="/" label={t.nav.fridge} />
      <h1 className="text-2xl font-bold">{t.labels.title}</h1>
      <p className="text-muted">
        <span className="inline-block">{t.labels.intro[0]}</span> <span className="inline-block">{t.labels.intro[1]}</span>
      </p>
      <Suspense fallback={<PageLoading text={t.common.loading} />}>
        <Lists />
      </Suspense>
    </main>
  );
}

type Wine = { id: string; winery: string; name: string; path: string | null };

async function Lists() {
  const [supabase, user, t] = await Promise.all([createClient(), getCurrentUser(), getT()]);
  // Wines with a bottle still in the cellar (not only drunk ones).
  const { data } = await supabase
    .from("wines")
    .select("id, winery, name, label_image_path, wine_vintages!inner(bottles!inner(status))")
    .eq("cellar_id", user.cellarId)
    .neq("wine_vintages.bottles.status", "consumed")
    .order("winery")
    .order("name");
  const wines: Wine[] = (data ?? []).map((w) => ({ id: w.id, winery: w.winery, name: w.name, path: w.label_image_path }));
  if (wines.length === 0) return (
    <>
      <p className="text-muted">{t.labels.empty}</p>
      <FirstBottleLink />
    </>
  );
  const pending = user.canEdit ? await loadPending(supabase, user.cellarId) : [];

  const missing = wines.filter((w) => !w.path);
  const fromWeb = wines.filter((w) => w.path?.includes("/web-"));
  return (
    <>
      {pending.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{t.labels.pending(pending.length)}</h2>
          <p className="text-sm text-muted">{t.labels.pendingHint}</p>
          <ul className="flex flex-col divide-y divide-muted/20 rounded-xl bg-surface px-4 shadow-sm">
            {pending.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 py-3">
                <span className="font-medium" dir="auto">
                  {p.winery} – {p.name}
                </span>
                <Suggestion id={p.id} url={p.url} path={p.path} thumb={p.thumb} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {missing.length === 0 ? (
        <p className="rounded-xl bg-surface p-4 text-center shadow-sm">{t.labels.allDone}</p>
      ) : (
        <Section title={t.labels.missing(missing.length)} wines={missing} cellarId={user.cellarId} canEdit={user.canEdit} />
      )}
      {fromWeb.length > 0 && (
        <Section title={t.labels.fromWeb(fromWeb.length)} hint={t.labels.fromWebHint} wines={fromWeb} cellarId={user.cellarId} canEdit={user.canEdit} />
      )}
    </>
  );
}

function Section({ title, hint, wines, cellarId, canEdit }: { title: string; hint?: string; wines: Wine[]; cellarId: string; canEdit: boolean }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {hint && <p className="text-sm text-muted">{hint}</p>}
      <ul className="flex flex-col divide-y divide-muted/20 rounded-xl bg-surface px-4 shadow-sm">
        {wines.map((w) => (
          <li key={w.id} className="flex flex-col gap-2 py-3">
            <span className="font-medium" dir="auto">
              {w.winery} – {w.name}
            </span>
            <LabelPhoto wineId={w.id} cellarId={cellarId} path={w.path} canEdit={canEdit} />
          </li>
        ))}
      </ul>
    </section>
  );
}

type Pending = { id: string; winery: string; name: string; url: string | null; path: string | null; thumb: string | null };

/** The photos an AI suggested (migration 58), each with a signed link to the full photo. */
async function loadPending(supabase: Awaited<ReturnType<typeof createClient>>, cellarId: string): Promise<Pending[]> {
  const { data } = await supabase
    .from("label_suggestions")
    .select("id, path, thumb, wines(winery, name)")
    .eq("cellar_id", cellarId)
    .eq("status", "pending")
    .order("created_at");
  const rows = data ?? [];
  const paths = rows.map((r) => r.path).filter((p): p is string => !!p);
  const { data: signed } = paths.length ? await supabase.storage.from(LABEL_BUCKET).createSignedUrls(paths, 3600) : { data: [] };
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return rows.map((r) => ({
    id: r.id,
    winery: r.wines?.winery ?? "",
    name: r.wines?.name ?? "",
    url: (r.path && urls.get(r.path)) || null,
    path: r.path,
    thumb: r.thumb,
  }));
}
