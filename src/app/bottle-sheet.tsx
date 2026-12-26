"use client";

import { useEffect, useState } from "react";
import { reportError } from "@/components/error-reporter";
import { useT } from "@/i18n/provider";
import { DragHandle } from "@/components/drag-handle";
import { PageDim } from "@/components/page-dim";
import { useDragToClose } from "@/lib/use-drag-to-close";
import { useSheetFocus } from "@/lib/use-sheet-focus";
import { takeBottleDetails, type BottleDetails } from "./bottle/details";
import { BottleHeader, DetailsView } from "./bottle/details-view";
import { DrinkForm } from "./bottle/drink-form";
import { EditForm } from "./bottle/edit-form";

/** What the page already knows about the bottle, shown at once while the rest loads. */
export type SheetPreview = { winery: string; name: string; year: number | null; thumb: string | null };

type Props = {
  bottleId: string;
  preview?: SheetPreview | null;
  /** The exact place in the fridge, in words. */
  place?: string | null;
  onClose: () => void;
  /** Only in the fridge itself: moving needs the fridge on screen. Elsewhere there is no move button. */
  onMove?: () => void;
  /** Called after a change, so the page reloads its data. */
  onChanged: () => void;
  /** Opened from the wine page itself: no link back to the same page. */
  onWinePage?: boolean;
};

/** The card that opens from the bottom when you tap a bottle. */
export function BottleSheet({ bottleId, preview, place, onClose, onMove, onChanged, onWinePage }: Props) {
  const t = useT();
  const [details, setDetails] = useState<BottleDetails | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [step, setStep] = useState<"details" | "drink" | "edit">("details");
  // The card waits a moment for its data and label photo, then slides up
  // whole. Showing it at once made it grow in steps (header, then photo, then
  // the rest). A slow network still gets the card after OPEN_WAIT_MS.
  const [open, setOpen] = useState(false);
  const { ref: panel, dismiss } = useDragToClose<HTMLDivElement>(onClose, open);

  useEffect(() => {
    let cancelled = false;
    const fallback = setTimeout(() => !cancelled && setOpen(true), OPEN_WAIT_MS);
    takeBottleDetails(bottleId)
      .then((d) => {
        if (cancelled) return;
        setDetails(d);
        setOpen(true);
      })
      .catch((e) => {
        if (cancelled) return;
        reportError("load", e);
        setLoadError(true);
        setOpen(true);
      });
    return () => {
      cancelled = true;
      clearTimeout(fallback);
    };
  }, [bottleId]);

  // Close with Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dismiss();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dismiss]);
  useSheetFocus(panel, open);

  // z-50: above the bottom navigation (z-40).
  return (
    // The screen dims only when the card starts rising, not while it waits for
    // its data: dimming first and the card a moment later felt slow (user, 4 Dec 2026).
    <div className={`sheet-layer z-50 flex items-end justify-center md:items-center md:p-6 ${open ? "sheet-backdrop" : ""}`} onClick={dismiss}>
      {open && <PageDim />}
      {open && (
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
          {loadError && <p role="alert">{t.bottle.loadFailed}</p>}
          {!details && !loadError && preview && (
            <>
              <BottleHeader winery={preview.winery} name={preview.name} year={preview.year} />
              {preview.thumb && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview.thumb} alt="" aria-hidden="true" className="h-56 self-center rounded-lg object-contain shadow-sm" />
              )}
            </>
          )}
          {!details && !loadError && <p className="text-muted">{t.common.loading}</p>}
          {details && step === "details" && (
            <DetailsView
              details={details}
              place={place}
              onDrink={() => setStep("drink")}
              onMove={onMove}
              onWinePage={onWinePage}
              onEdit={() => setStep("edit")}
              onClose={dismiss}
            />
          )}
          {details && step === "drink" && <DrinkForm details={details} onCancel={() => setStep("details")} onDone={onChanged} />}
          {details && step === "edit" && <EditForm details={details} onCancel={() => setStep("details")} onDone={onChanged} />}
        </div>
      )}
    </div>
  );
}

/** How long the card waits for its data before it opens anyway, with what the page already knows. */
const OPEN_WAIT_MS = 700;

