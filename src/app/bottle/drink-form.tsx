"use client";

import { useState } from "react";
import { ScoreInput } from "@/components/score-input";
import { useT } from "@/i18n/provider";
import { createClient } from "@/lib/supabase/client";
import { inputClass, type BottleDetails } from "./details";
import { ErrorNote } from "./error-note";
import { offerDrinkUndo } from "@/components/undo-drink-bar";

// Local date, not UTC: after midnight in Israel, toISOString() still says "yesterday".
const today = () => new Date().toLocaleDateString("en-CA");

/** "We drank it": date, tasting notes, and an optional updated rating. */
export function DrinkForm({ details: d, onCancel, onDone }: { details: BottleDetails; onCancel: () => void; onDone: () => void }) {
  const current = d.vintageRating ?? d.wineRating;
  const t = useT();
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [score, setScore] = useState(current ? String(current) : "");
  const [forVintage, setForVintage] = useState(d.year !== null);
  // Separate ratings: one score per full household member (spec). Opening
  // it pre-fills each person with their own score, or the shared one.
  const canSplit = d.members.length > 1;
  const [separate, setSeparate] = useState(canSplit && d.personalRatings.length > 0);
  const ownScore = (id: string) =>
    d.personalRatings.find((r) => r.raterId === id && r.vintageId === d.vintageId)?.score ??
    d.personalRatings.find((r) => r.raterId === id && r.vintageId === null)?.score ??
    current;
  const [scores, setScores] = useState<Record<string, string>>(() =>
    Object.fromEntries(d.members.map((m) => [m.id, ownScore(m.id) ? String(ownScore(m.id)) : ""])),
  );
  const [buyAgain, setBuyAgain] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    const scoreNum = score ? Number(score) : null;
    const valid = (n: number | null) => n === null || (!Number.isNaN(n) && n >= 1 && n <= 5);
    const personal = d.members.map((m) => ({ id: m.id, n: scores[m.id] ? Number(scores[m.id]) : null }));
    if (separate ? !personal.every((p) => valid(p.n)) : !valid(scoreNum)) {
      setError(t.drink.badScore);
      return;
    }
    setSaving(true);
    setError(null);
    const supabase = createClient();

    const { data: tastingId, error: drinkError } = await supabase.rpc("drink_bottle", {
      p_bottle_id: d.id,
      p_tasted_on: date,
      p_notes: notes.trim() || undefined,
    });
    if (drinkError) {
      setSaving(false);
      setError(t.drink.saveFailed);
      return;
    }
    // A few seconds of "Undo", in case "Cheers!" was pressed by mistake.
    offerDrinkUndo({ tastingId, status: d.status, zoneId: d.zoneId, slot: d.slot });

    // "לקנות שוב" puts the wine on the wishlist (this vintage).
    if (buyAgain) {
      await supabase.rpc("add_to_wishlist", { p_winery: d.winery, p_name: d.name, p_type: d.type, p_year: d.year ?? undefined });
    }

    // The bottle is already marked as drunk; a failed rating is reported
    // but doesn't undo that.
    const toSave = separate
      ? personal.filter((p) => p.n !== null && p.n !== ownScore(p.id)).map((p) => ({ score: p.n!, rater: p.id }))
      : scoreNum !== null && scoreNum !== current
        ? [{ score: scoreNum, rater: undefined }]
        : [];
    const results = await Promise.all(
      toSave.map((r) =>
        supabase.rpc("set_rating", {
          p_wine_id: d.wineId,
          p_score: r.score,
          p_vintage_id: forVintage ? d.vintageId : undefined,
          p_rater_id: r.rater,
        }),
      ),
    );
    {
      const rateError = results.find((r) => r.error)?.error;
      if (rateError) {
        setSaving(false);
        setError(t.drink.scoreLost);
        onDone();
        return;
      }
    }
    onDone();
  }

  return (
    <>
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted" dir="auto">
          {d.winery}
        </p>
        <h2 className="text-xl font-bold">
          {/* U+2068/U+2069 isolate the name (like dir="auto" inside a string), so a
              Hebrew name in English, or the reverse, keeps the year after it. */}
          {t.drink.title(`\u2068${d.name}\u2069`, String(d.year ?? "NV"))}
        </h2>
      </header>

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted">{t.drink.when}</span>
        <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} className={inputClass} />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted">{t.drink.notes}</span>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} dir="auto" rows={3} maxLength={4000} className={inputClass} />
      </label>

      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-1 flex w-full justify-between gap-2 text-muted">
          <span>{t.drink.scoreOptional}</span>
          {current ? <span>{t.drink.currentScore(Number(current).toFixed(1))}</span> : null}
        </legend>
        {separate ? (
          d.members.map((m) => (
            <div key={m.id} className="flex flex-col gap-1">
              <span dir="auto" className="font-medium">
                {m.name}
              </span>
              <ScoreInput value={scores[m.id] ?? ""} onChange={(v) => setScores((s) => ({ ...s, [m.id]: v }))} label={t.drink.scoreOf(m.name)} />
            </div>
          ))
        ) : (
          <ScoreInput value={score} onChange={setScore} />
        )}
        {canSplit && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={separate} onChange={(e) => setSeparate(e.target.checked)} />
            {t.drink.separate}
          </label>
        )}
        {d.year !== null && (
          <div className="flex gap-4">
            <label className="flex items-center gap-2">
              <input type="radio" checked={forVintage} onChange={() => setForVintage(true)} />
              {t.drink.forVintage(d.year)}
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" checked={!forVintage} onChange={() => setForVintage(false)} />
              {t.drink.forWine}
            </label>
          </div>
        )}
      </fieldset>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={buyAgain} onChange={(e) => setBuyAgain(e.target.checked)} />
        {t.drink.buyAgain}
      </label>

      <ErrorNote message={error} />

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={confirm}
          disabled={saving}
          className="rounded-full bg-accent px-4 py-3 font-medium text-white disabled:opacity-60 dark:text-black"
        >
          {saving ? t.bottleForm.saving : t.drink.cheers}
        </button>
        <button type="button" onClick={onCancel} className="rounded-full border border-muted/40 px-4 py-3">
          {t.cellar.cancel}
        </button>
      </div>
    </>
  );
}
