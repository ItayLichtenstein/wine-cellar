"use client";

import { useT } from "@/i18n/provider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { inputClass } from "@/app/bottle/details";
import { createClient } from "@/lib/supabase/client";
import { linkLabel } from "@/lib/wine-extra";
import { refreshAfterChange } from "@/lib/own-change";

export type Wish = { id: string; winery: string; name: string; year: number | null; note: string; link: string; source: string };

export function Wishlist({ wishes, canEdit }: { wishes: Wish[]; canEdit: boolean }) {
  const router = useRouter();
  const WL = useT().wishlist;
  const [winery, setWinery] = useState("");
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A removed wish leaves the list at once, not after the server answers (it comes back if that fails).
  const [gone, setGone] = useState<string[]>([]);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    const y = year.trim() ? Number(year) : null;
    if (y !== null && !(Number.isInteger(y) && y >= 1900 && y <= 2100)) return setError(WL.badYear);
    if (link.trim() && !linkLabel(link.trim())) return setError(WL.badLink);
    if (isDuplicate) return;
    setBusy(true);
    setError(null);
    const { error: e } = await createClient().rpc("add_to_wishlist", {
      p_winery: winery,
      p_name: name,
      p_year: y ?? undefined,
      p_note: note,
      p_link: link,
    });
    setBusy(false);
    if (e) return setError(WL.addFailed);
    setWinery("");
    setName("");
    setYear("");
    setNote("");
    setLink("");
    refreshAfterChange(router);
  }

  const shownWishes = wishes.filter((w) => !gone.includes(w.id));
  // Same wine and vintage as a wish already on the list (the database keeps
  // one per wine and vintage, so adding it again would add nothing new).
  const typedYear = year.trim() ? Number(year) : null;
  const isDuplicate = shownWishes.some(
    (w) =>
      w.winery.toLowerCase() === winery.trim().toLowerCase() &&
      w.name.toLowerCase() === name.trim().toLowerCase() &&
      w.year === typedYear,
  );

  async function remove(id: string) {
    setGone((g) => [...g, id]);
    const { error: e } = await createClient().from("wishlist_items").delete().eq("id", id);
    if (e) {
      setGone((g) => g.filter((x) => x !== id));
      return setError(WL.deleteFailed);
    }
    refreshAfterChange(router);
  }

  return (
    <>
      {shownWishes.length === 0 ? (
        <p className="text-muted">
          <span className="inline-block">{WL.intro[0]}</span>{" "}
          <span className="inline-block">{WL.intro[1]}</span>
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-muted/20 rounded-xl bg-surface shadow-sm">
          {shownWishes.map((w) => (
            <li key={w.id} className="flex flex-col gap-1 px-4 py-3">
              <span className="flex items-baseline justify-between gap-2">
                <span dir="auto" className="min-w-0">
                  {w.winery} – {w.name}
                </span>
                <span className="shrink-0 text-sm text-muted tabular-nums">{w.year ?? WL.anyYear}</span>
              </span>
              {w.note && <span className="text-sm" dir="auto">{w.note}</span>}
              {w.source && <span className="text-xs text-muted" dir="auto">{w.source}</span>}
              <span className="flex flex-wrap gap-4 text-sm">
                {canEdit && (
                  <Link href={`/bottles/new?wish=${w.id}`} className="font-medium underline underline-offset-2">
                    {WL.bought}
                  </Link>
                )}
                {w.link && linkLabel(w.link) && (
                  <a href={w.link} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                    {linkLabel(w.link)}
                  </a>
                )}
                {canEdit && (
                  <button type="button" onClick={() => remove(w.id)} className="text-muted underline underline-offset-2">
                    {WL.remove}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Viewers read only (spec); RLS would refuse anyway. */}
      {canEdit && (
        <form onSubmit={add} className="flex flex-col gap-2 rounded-xl bg-surface p-3 shadow-sm">
          <h2 className="font-semibold">{WL.addTitle}</h2>
          <div className="grid grid-cols-2 items-start gap-2">
            <input value={winery} onChange={(e) => setWinery(e.target.value)} placeholder={WL.winery} dir="auto" maxLength={120} required aria-label={WL.winery} className={inputClass} />
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={WL.name} dir="auto" maxLength={120} required aria-label={WL.name} className={inputClass} />
            {/* The hint sits under the field: inside it, it was cut off on a phone. */}
            <div className="flex flex-col gap-1">
              <input value={year} onChange={(e) => setYear(e.target.value)} placeholder={WL.year} inputMode="numeric" maxLength={4} aria-label={WL.year} aria-describedby="wishlist-year-hint" className={inputClass} />
              <p id="wishlist-year-hint" className="px-1 text-xs text-muted">
                {WL.yearHint}
              </p>
            </div>
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder={WL.linkPlaceholder} type="url" dir="ltr" maxLength={500} aria-label={WL.link} className={inputClass} />
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={WL.notePlaceholder} dir="auto" maxLength={500} aria-label={WL.note} className={inputClass} />
          {isDuplicate && <p className="text-sm font-medium text-accent">{WL.alreadyThere}</p>}
          <button type="submit" disabled={busy || isDuplicate} className="self-start rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:text-black">
            {busy ? WL.adding : WL.add}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </>
  );
}
