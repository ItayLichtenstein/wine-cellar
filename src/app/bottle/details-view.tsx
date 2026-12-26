"use client";

import { useCurrency } from "@/components/currency";
import Link from "@/components/link";
import { useState } from "react";
import { useEnglishSite, useLocale, useT } from "@/i18n/provider";
import { countryName, grapeNames } from "@/lib/wine-names";
import { YearRange } from "@/components/year-range";
import { createClient } from "@/lib/supabase/client";
import { criticSummary, linkLabel, ratingLine, vintageBreakdown } from "@/lib/wine-extra";
import { LabelPhoto } from "./label-photo";
import { DRINK_STATES, drinkState } from "@/lib/drink-state";
import { formatPrice, type BottleDetails } from "./details";
import { CloseButton } from "@/components/close-button";

export function DetailsView({
  details: d,
  place,
  onDrink,
  onMove,
  onEdit,
  onClose,
  onWinePage,
}: {
  details: BottleDetails;
  place?: string | null;
  onDrink: () => void;
  onMove?: () => void;
  onEdit: () => void;
  onClose: () => void;
  onWinePage?: boolean;
}) {
  const t = useT();
  const symbol = useCurrency();
  const englishSite = useEnglishSite();
  const locale = useLocale();
  // Same inputs as the fridge badge (including the peak), so both always agree.
  const state = drinkState(
    { drinkFrom: d.drinkFrom, drinkTo: d.drinkTo, peakFrom: d.peakFrom, peakTo: d.peakTo },
    new Date().getFullYear(),
  );
  const rating = d.vintageRating ?? d.wineRating;
  const canDrink = d.canEdit && d.status !== "consumed";

  return (
    <>
      {/* The × sits where it sits in every sheet (decision 3א on the design board). */}
      <div className="flex items-start justify-between gap-2">
        <BottleHeader winery={d.winery} name={d.name} year={d.year} />
        <CloseButton onClick={onClose} label={t.common.close} />
      </div>

      <LabelPhoto
        wineId={d.wineId}
        cellarId={d.cellarId}
        path={d.labelPath}
        initialUrl={d.labelUrl}
        thumb={d.labelThumb}
        canEdit={d.canEdit && d.status !== "consumed"}
      />

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        {place && (
          <Row label={t.bottle.where}>
            <span dir="auto">{place}</span>
          </Row>
        )}
        <dt className="text-muted">{t.bottle.ripeness}</dt>
        <dd className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="size-3 shrink-0 rounded-sm" style={{ backgroundColor: DRINK_STATES[state].color }} aria-hidden="true" />
          <span>{t.drinkState[state]}</span>
          <YearRange from={d.drinkFrom} to={d.drinkTo} words={t.common} parens className="text-muted" />
        </dd>
        {(d.peakFrom || d.peakTo) && (
          <>
            <dt className="text-muted">{t.bottle.peak}</dt>
            {/* The range reads left to right in both languages; the cell itself follows the page. */}
            <dd>
              <YearRange from={d.peakFrom} to={d.peakTo} words={t.common} />
            </dd>
          </>
        )}
        {[
          [t.bottle.grape, grapeNames(d.extra.grape, locale)],
          [t.bottle.body, d.extra.body ? t.body[d.extra.body] : ""],
          [t.bottle.origin, [d.extra.region, countryName(d.extra.country, locale)].filter(Boolean).join(", ")],
          [t.bottle.critics, criticSummary(d.extra.critics, t) ?? ""],
          [t.bottle.alcohol, d.extra.alcohol ? `${d.extra.alcohol}%` : ""],
          [t.bottle.kosher, englishSite ? "" : d.extra.kosher === "yes" ? t.bottle.kosherYes : d.extra.kosher === "no" ? t.bottle.kosherNo : ""],
          [t.bottle.shape, d.extra.shape === "burgundy" ? t.bottle.burgundy : ""],
          // Only a size that is not the ordinary one: a standard bottle says so only on the wine page.
          [t.bottle.size, d.size && d.size !== "standard" ? t.bottleSize[d.size] : ""],
        ]
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <Row key={k} label={k}>
              <span dir="auto">{v}</span>
            </Row>
          ))}
        {d.extra.link && linkLabel(d.extra.link, t) && (
          <Row label={t.bottle.link}>
            {/* rel=noopener noreferrer: the opened site can't control this tab or see where it came from. */}
            <a href={d.extra.link} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              {linkLabel(d.extra.link, t)}
            </a>
          </Row>
        )}
        {d.wineYears.length > 1 && (
          <Row label={t.bottle.inCellar}>
            <span dir="ltr">{vintageBreakdown(d.wineYears)}</span>
          </Row>
        )}
        {/* A friend who hides prices sends none: no row, not a "—" that reads as "no price". */}
        {(d.canEdit || formatPrice(d, t, symbol) !== "—") && (
          <>
            <dt className="text-muted">{t.bottle.price}</dt>
            <dd>{formatPrice(d, t, symbol)}</dd>
          </>
        )}
        {/* No score yet: no row at all (an empty "not yet" on every new bottle was noise). */}
        {ratingLine(d.personalRatings, rating, d.vintageId, t) && (
          <Row label={t.bottle.score}>{ratingLine(d.personalRatings, rating, d.vintageId, t)}</Row>
        )}
        {d.note && (
          <>
            <dt className="text-muted">{t.bottle.note}</dt>
            <dd dir="auto">{d.note}</dd>
          </>
        )}
      </dl>

      {canDrink && (
        <div className={`grid gap-2 ${onMove ? "grid-cols-2" : "grid-cols-1"}`}>
          <button type="button" onClick={onDrink} className="rounded-full bg-accent px-4 py-3 font-medium text-on-accent">
            {t.bottle.drank}
          </button>
          {onMove && (
            <button type="button" onClick={onMove} className="rounded-full border border-muted/40 px-4 py-3">
              {d.status === "stored" ? t.bottle.move : t.bottle.place}
            </button>
          )}
        </div>
      )}
      {/* The wine page is a place to go: a row with an arrow. Editing is a quiet
          button, and deleting lives in the edit form, away from a stray tap. */}
      <div className="flex items-center justify-between gap-2 border-t border-muted/20 pt-3 text-sm">
        {d.isFriend ? (
          <AddToMyWishlist wineId={d.wineId} year={d.year} />
        ) : onWinePage ? (
          <span />
        ) : (
          <Link href={`/wines/${d.wineId}`} className="-ms-2 flex min-h-11 items-center gap-1 rounded-full px-2 font-medium hover:bg-surface">
            {t.bottle.winePage}
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </Link>
        )}
        {d.canEdit && (
          <button type="button" onClick={onEdit} className="-me-2 flex min-h-11 items-center gap-1.5 rounded-full px-3 font-medium text-accent hover:bg-accent/10">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
            </svg>
            {t.bottle.edit}
          </button>
        )}
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

/**
 * Deleting is for a bottle entered by mistake (a drunk bottle is "שתינו").
 * Two steps, so one stray tap never deletes anything.
 */
export function DeleteButton({ bottleId, onDeleted }: { bottleId: string; onDeleted: () => void }) {
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function remove() {
    setBusy(true);
    const { error } = await createClient().from("bottles").delete().eq("id", bottleId);
    if (error) {
      setBusy(false);
      setFailed(true);
      return;
    }
    onDeleted();
  }

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="-ms-2 flex min-h-11 items-center self-start rounded-full px-2 text-sm font-medium text-danger hover:bg-danger/10">
        {t.bottle.deleteBottle}
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      <span>{failed ? t.bottle.deleteFailed : t.bottle.deleteAsk}</span>
      <button
        type="button"
        onClick={remove}
        disabled={busy}
        className="rounded-full bg-danger px-3 py-1 font-medium text-on-danger disabled:opacity-60"
      >
        {failed ? t.bottle.tryAgain : t.bottle.deleteYes}
      </button>
      <button type="button" onClick={() => setConfirming(false)} className="rounded-full border border-muted/40 px-3 py-1">
        {t.cellar.cancel}
      </button>
    </span>
  );
}

/** In a friend's cellar: "I want this too" copies the wine into my wishlist. */
function AddToMyWishlist({ wineId, year }: { wineId: string; year: number | null }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");

  async function add() {
    setState("busy");
    const { error } = await createClient().rpc("add_friend_wine_to_wishlist", {
      p_wine_id: wineId,
      p_year: year ?? undefined,
    });
    setState(error ? "failed" : "done");
  }

  if (state === "done") {
    return (
      <Link href="/wishlist" className="font-medium underline underline-offset-2">
        {t.bottle.wishAdded}
      </Link>
    );
  }
  return (
    <button type="button" onClick={add} disabled={state === "busy"} className="font-medium underline underline-offset-2">
      {state === "failed" ? t.bottle.wishFailed : t.bottle.wishAdd}
    </button>
  );
}

/** Winery, name and year: the top of the card, also shown while the rest loads. */
export function BottleHeader({ winery, name, year }: { winery: string; name: string; year: number | null }) {
  return (
    <header className="flex min-w-0 flex-col gap-1">
      {/* Same side as the name below it, even when the winery is in English. */}
      <p className="text-sm text-muted">
        <span dir="auto">{winery}</span>
      </p>
      <h2 className="text-2xl font-bold">
        <span dir="auto">{name}</span> <span className="font-normal text-muted">{year ?? "NV"}</span>
      </h2>
    </header>
  );
}
