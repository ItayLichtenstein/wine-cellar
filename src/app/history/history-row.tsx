"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { inputClass } from "@/app/bottle/details";
import { ErrorNote } from "@/app/bottle/error-note";
import { useT } from "@/i18n/provider";
import { createClient } from "@/lib/supabase/client";
import type { HistoryEntry } from "@/lib/fridges";

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time

/**
 * One line in the history. An editor can fix the date, place and notes.
 * Only a rating added from outside the cellar can be deleted: deleting the
 * entry of a bottle we drank would leave that bottle drunk with no history
 * (right after "Cheers!" there's undo for that).
 */
export function HistoryRow({ entry: e, date, score, canEdit }: { entry: HistoryEntry; date: string; score: React.ReactNode; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <EditEntry entry={e} onDone={() => setEditing(false)} />;
  return (
    <li className="flex flex-col gap-0.5 px-4 py-3">
      <span className="flex items-baseline justify-between gap-2">
        {/* The name may be cut ("…"), the vintage never is. */}
        <span className="flex min-w-0 items-baseline gap-1">
          {e.wineId ? (
            <Link href={`/wines/${e.wineId}`} dir="auto" className="min-w-0 truncate underline-offset-2 hover:underline">
              {e.title}
            </Link>
          ) : (
            <span dir="auto" className="min-w-0 truncate">
              {e.title}
            </span>
          )}
          <span className="shrink-0 text-muted tabular-nums">{e.year ?? "NV"}</span>
        </span>
        <span className="shrink-0 text-xs text-muted">{date}</span>
      </span>
      <span className="flex items-baseline justify-between gap-2 text-xs text-muted">
        <span dir="auto">{e.place}</span>
        <span className="flex shrink-0 items-baseline gap-3">
          {score}
          {canEdit && <EditButton onClick={() => setEditing(true)} />}
        </span>
      </span>
      {e.notes && (
        <span className="text-sm" dir="auto">
          {e.notes}
        </span>
      )}
    </li>
  );
}

function EditButton({ onClick }: { onClick: () => void }) {
  const t = useT();
  return (
    <button type="button" onClick={onClick} className="underline underline-offset-2">
      {t.bottle.edit}
    </button>
  );
}

function EditEntry({ entry: e, onDone }: { entry: HistoryEntry; onDone: () => void }) {
  const t = useT();
  const h = t.history;
  const router = useRouter();
  const [date, setDate] = useState(e.tastedOn);
  const [place, setPlace] = useState(e.place);
  const [notes, setNotes] = useState(e.notes);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(call: PromiseLike<{ error: unknown }>, failed: string) {
    setBusy(true);
    setError(null);
    const { error: e } = await call;
    setBusy(false);
    if (e) return setError(failed);
    onDone();
    router.refresh();
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    run(
      createClient()
        .from("tastings")
        .update({ tasted_on: date, place: place.trim() || null, notes: notes.trim() || null })
        .eq("id", e.id),
      h.saveFailed,
    );
  }

  return (
    <li className="px-4 py-3">
      <form onSubmit={save} className="flex flex-col gap-3">
        <p className="font-medium">
          <span dir="auto">{e.title}</span> <span className="text-muted tabular-nums">{e.year ?? "NV"}</span>
        </p>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">{h.when}</span>
          <input type="date" value={date} max={today()} onChange={(x) => setDate(x.target.value)} required className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">{h.where}</span>
          <input value={place} onChange={(x) => setPlace(x.target.value)} dir="auto" maxLength={120} placeholder={h.wherePlaceholder} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">{h.notes}</span>
          <textarea value={notes} onChange={(x) => setNotes(x.target.value)} dir="auto" rows={3} maxLength={2000} className={inputClass} />
        </label>
        <ErrorNote message={error} />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button type="submit" disabled={busy} className="rounded-full bg-accent px-4 py-2 font-medium text-white disabled:opacity-60 dark:text-black">
            {t.common.save}
          </button>
          <button type="button" onClick={onDone} className="rounded-full border border-muted/40 px-4 py-2">
            {t.cellar.cancel}
          </button>
          {!e.fromCellar &&
            (confirming ? (
              <span className="flex basis-full flex-wrap items-center gap-2">
                <span>{h.deleteAsk}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(createClient().from("tastings").delete().eq("id", e.id), t.bottle.deleteFailed)}
                  className="rounded-full bg-red-700 px-3 py-1 font-medium text-white disabled:opacity-60 dark:bg-red-500 dark:text-black"
                >
                  {t.bottle.deleteYes}
                </button>
                <button type="button" onClick={() => setConfirming(false)} className="rounded-full border border-muted/40 px-3 py-1">
                  {t.cellar.cancel}
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirming(true)} className="ms-auto text-muted underline underline-offset-2">
                {t.bottle.delete}
              </button>
            ))}
        </div>
      </form>
    </li>
  );
}
