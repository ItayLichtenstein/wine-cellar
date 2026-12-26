"use client";

import { withSign } from "@/lib/currency";
import { useCurrency } from "@/components/currency";
import { YearRange, yearRangeText } from "@/components/year-range";
import { useEffect } from "react";
import { useEnglishSite, useLocale, useT } from "@/i18n/provider";
import { countryName, grapeNames } from "@/lib/wine-names";
import { DragHandle } from "@/components/drag-handle";
import { PageDim } from "@/components/page-dim";
import { CloseButton } from "@/components/close-button";
import { useDragToClose } from "@/lib/use-drag-to-close";
import { useSheetFocus } from "@/lib/use-sheet-focus";
import { DRINK_STATES } from "@/lib/drink-state";
import type { SharedBottle } from "@/lib/shared-cellar";
import { criticSummary } from "@/lib/wine-extra";

/**
 * A bottle card for a guest with a view link: what a wine list would say
 * about it (winery, type, grape, origin, drink window, critics), never the
 * household's notes or ratings – those are not even in the data it gets.
 */
export function GuestBottleSheet({ bottle: b, showPrice, onClose }: { bottle: SharedBottle; showPrice: boolean; onClose: () => void }) {
  const t = useT();
  const symbol = useCurrency();
  const englishSite = useEnglishSite();
  const locale = useLocale();
  const { ref: panel, dismiss } = useDragToClose<HTMLDivElement>(onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dismiss();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dismiss]);
  useSheetFocus(panel);

  const range = (from: number | null, to: number | null) => yearRangeText(from, to, t.common);
  const rows: [string, string, ("ltr" | "auto")?][] = [
    [t.guest.type, t.wineType[b.type as keyof typeof t.wineType] ?? ""],
    [t.bottle.grape, grapeNames(b.grape, locale), "auto"],
    [t.bottle.origin, [b.region, countryName(b.country, locale)].filter(Boolean).join(", "), "auto"],
    [t.bottle.body, b.body ? t.body[b.body] : ""],
    [t.bottle.peak, range(b.peakFrom, b.peakTo), b.peakFrom && b.peakTo ? "ltr" : "auto"],
    [t.bottle.critics, criticSummary(b.critics, t) ?? "", "auto"],
    [t.bottle.alcohol, b.alcohol ? `${b.alcohol}%` : ""],
    [t.bottle.kosher, englishSite ? "" : b.kosher === "yes" ? t.bottle.kosherYes : b.kosher === "no" ? t.bottle.kosherNo : ""],
    [t.guest.where, b.where],
    [t.bottle.price, showPrice && b.price !== null ? withSign(b.price, symbol) : ""],
  ];

  return (
    <div className="sheet-backdrop sheet-layer z-50 flex items-end justify-center md:items-center md:p-6" onClick={dismiss}>
      <PageDim />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t.bottle.sheet}
        onClick={(e) => e.stopPropagation()}
        className="sheet-up sheet-gentle outline-none flex max-h-[85dvh] w-full max-w-xl flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-3xl bg-background p-5 pb-[calc(2rem+var(--nav-safe))] md:rounded-3xl md:pb-6 shadow-2xl"
      >
        <DragHandle />
        {/* The × at the top, as in every sheet (decision 3א). */}
        <header className="flex items-start gap-3">
          {b.thumb && (
            // eslint-disable-next-line @next/next/no-img-element -- a 4KB data: URL; next/image adds nothing here
            <img src={b.thumb} alt="" className="h-24 w-18 shrink-0 rounded-lg object-cover shadow-sm" />
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm text-muted">
              <span dir="auto">{b.winery}</span>
            </p>
            <h2 className="text-2xl font-bold">
              <span dir="auto">{b.name}</span> <span className="font-normal text-muted">{b.year ?? "NV"}</span>
            </h2>
          </div>
          <span className="ms-auto shrink-0">
            <CloseButton onClick={dismiss} label={t.common.close} />
          </span>
        </header>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted">{t.bottle.ripeness}</dt>
          <dd className="flex items-center gap-2">
            <span className="size-3 rounded-sm" style={{ backgroundColor: DRINK_STATES[b.state].color }} aria-hidden="true" />
            {t.drinkState[b.state]}
            {range(b.drinkFrom, b.drinkTo) && (
              <YearRange from={b.drinkFrom} to={b.drinkTo} words={t.common} parens className="text-muted" />
            )}
          </dd>
          {rows
            .filter(([, v]) => v)
            .map(([k, v, dir]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{k}</dt>
                <dd>
                  <span dir={dir}>{v}</span>
                </dd>
              </div>
            ))}
        </dl>
      </div>
    </div>
  );
}
