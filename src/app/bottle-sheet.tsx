"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/provider";
import { loadBottleDetails, type BottleDetails } from "./bottle/details";
import { BottleHeader, DetailsView } from "./bottle/details-view";
import { DrinkForm } from "./bottle/drink-form";
import { EditForm } from "./bottle/edit-form";

/** What the page already knows about the bottle, shown at once while the rest loads. */
export type SheetPreview = { winery: string; name: string; year: number | null; thumb: string | null };

type Props = {
  bottleId: string;
  preview?: SheetPreview | null;
  onClose: () => void;
  /** Only in the fridge itself: moving needs the fridge on screen. Elsewhere there is no move button. */
  onMove?: () => void;
  /** Called after a change, so the page reloads its data. */
  onChanged: () => void;
  /** Opened from the wine page itself: no link back to the same page. */
  onWinePage?: boolean;
};

/** The card that opens from the bottom when you tap a bottle. */
export function BottleSheet({ bottleId, preview, onClose, onMove, onChanged, onWinePage }: Props) {
  const t = useT();
  const [details, setDetails] = useState<BottleDetails | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [step, setStep] = useState<"details" | "drink" | "edit">("details");
  // The card waits a moment for its data and label photo, then slides up
  // whole. Showing it at once made it grow in steps (header, then photo, then
  // the rest). A slow network still gets the card after OPEN_WAIT_MS.
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const fallback = setTimeout(() => !cancelled && setOpen(true), OPEN_WAIT_MS);
    loadBottleDetails(bottleId)
      .then(async (d) => {
        if (d.labelUrl) await preload(d.labelUrl);
        if (cancelled) return;
        setDetails(d);
        setOpen(true);
      })
      .catch(() => {
        if (cancelled) return;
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
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // z-50: above the bottom navigation (z-40).
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onClose}>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.bottle.sheet}
          onClick={(e) => e.stopPropagation()}
          className="sheet-up flex max-h-[85vh] w-full max-w-xl flex-col gap-4 overflow-y-auto rounded-t-3xl bg-background p-5 pb-8 shadow-2xl"
        >
          <div className="mx-auto h-1.5 w-10 rounded-full bg-muted/40" aria-hidden="true" />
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
              onDrink={() => setStep("drink")}
              onMove={onMove}
              onWinePage={onWinePage}
              onEdit={() => setStep("edit")}
              onClose={onClose}
              onDeleted={onChanged}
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

/** Resolves once the photo is decoded (or failed, or took too long), so it appears together with the card. */
function preload(src: string): Promise<void> {
  const img = new Image();
  img.src = src;
  const decoded = img.decode().catch(() => undefined);
  return Promise.race([decoded, new Promise<void>((r) => setTimeout(r, OPEN_WAIT_MS))]);
}
