"use client";

import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { inputClass } from "@/app/bottle/details";
import { ErrorNote } from "@/app/bottle/error-note";
import { useT } from "@/i18n/provider";
import { ScoreInput } from "@/components/score-input";
import { createClient } from "@/lib/supabase/client";
import type { HistoryEntry } from "@/lib/fridges";
import { refreshAfterChange } from "@/lib/own-change";

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time

/**
 * One line in the history. An editor can fix the date, place, notes and
 * their own score.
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
    <button type="button" onClick={onClick} className="hit-44 -mx-1.5 rounded-full px-1.5 font-medium text-accent hover:bg-accent/10">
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
  const [score, setScore] = useState(""); // "" = keep the current score
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(calls: PromiseLike<{ error: unknown }>[], failed: string) {
    setBusy(true);
    setError(null);
    const results = await Promise.all(calls);
    setBusy(false);
    if (results.some((r) => r.error)) return setError(failed);
    onDone();
    refreshAfterChange(router);
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    const supabase = createClient();
    const calls: PromiseLike<{ error: unknown }>[] = [
      supabase.from("tastings").update({ tasted_on: date, place: place.trim() || null, notes: notes.trim() || null }).eq("id", e.id),
    ];
    // My own score, for the vintage when there is one (as "Cheers!" saves it).
    if (score !== "" && e.wineId) {
      calls.push(supabase.rpc("set_rating", { p_wine_id: e.wineId, p_score: Number(score), p_vintage_id: e.vintageId ?? undefined }));
    }
    run(calls, h.saveFailed);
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
        {/* Not a <label>: the score control has several buttons of its own. */}
        <div className="flex flex-col gap-1 text-sm">
          <span className="flex justify-between gap-2 text-muted">
            <span>{t.drink.scoreOptional}</span>
            {e.score !== null && <span>{t.drink.currentScore(e.score.toFixed(1))}</span>}
          </span>
          <ScoreInput value={score} onChange={setScore} />
        </div>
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
          <button type="submit" disabled={busy} className="rounded-full bg-accent px-4 py-2 font-medium text-on-accent disabled:opacity-60">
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
                  onClick={() => run([createClient().from("tastings").delete().eq("id", e.id)], t.bottle.deleteFailed)}
                  className="rounded-full bg-danger px-3 py-1 font-medium text-on-danger disabled:opacity-60"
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
