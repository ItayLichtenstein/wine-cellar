"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DragHandle } from "@/components/drag-handle";
import { PageDim } from "@/components/page-dim";
import { useLocale, useT } from "@/i18n/provider";
import { CURRENCIES, MAIN_CURRENCIES, type Currency } from "@/lib/currency";
import { refreshAfterChange } from "@/lib/own-change";
import { createClient } from "@/lib/supabase/client";
import { useDragToClose } from "@/lib/use-drag-to-close";

const isMain = (c: Currency) => (MAIN_CURRENCIES as readonly Currency[]).includes(c);
const OTHERS = (Object.keys(CURRENCIES) as Currency[]).filter((c) => !isMain(c));

/** "A$ AUD", or only "CHF" when the code is the sign. */
const signAndCode = (c: Currency) => (CURRENCIES[c] === c ? c : `${CURRENCIES[c]} ${c}`);

/** The choice itself, for settings and for the first sign-in: three common ones, and a list behind "Other". */
export function CurrencyChoice({ value, disabled, onPick }: { value: Currency; disabled?: boolean; onPick: (c: Currency) => void }) {
  const t = useT();
  const [more, setMore] = useState(false);
  const chip = (on: boolean) => `rounded-lg py-2 text-sm ${on ? "bg-accent font-medium text-on-accent" : "text-muted"}`;
  return (
    <>
      <div role="group" aria-label={t.settings.currency} className="grid grid-cols-4 gap-1 rounded-xl bg-surface p-1 shadow-sm">
        {MAIN_CURRENCIES.map((c) => (
          <button key={c} type="button" aria-pressed={value === c} disabled={disabled} onClick={() => onPick(c)} className={chip(value === c)}>
            {signAndCode(c)}
          </button>
        ))}
        {/* One of the others picked: it takes the button's place, and a tap opens the list again. */}
        <button type="button" aria-haspopup="dialog" aria-pressed={!isMain(value)} disabled={disabled} onClick={() => setMore(true)} className={chip(!isMain(value))}>
          {isMain(value) ? t.settings.currencyOther : signAndCode(value)}
        </button>
      </div>
      <MoreCurrencies
        open={more}
        value={value}
        onClose={() => setMore(false)}
        onPick={(c) => {
          setMore(false);
          onPick(c);
        }}
      />
    </>
  );
}

/** The rest of the currencies, in the same sheet as the app's other windows. */
function MoreCurrencies({ open, value, onClose, onPick }: { open: boolean; value: Currency; onClose: () => void; onPick: (c: Currency) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useT();
  const locale = useLocale();
  const { ref: panel, dismiss } = useDragToClose<HTMLDivElement>(onClose, open);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const names = new Intl.DisplayNames([locale], { type: "currency" });
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // Escape: slides away like every other way to close.
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => e.target === e.currentTarget && dismiss()}
      aria-label={t.settings.currencyMore}
      className="sheet-gentle-dialog m-0 mt-auto w-full max-w-none overflow-clip md:overflow-visible bg-transparent p-0 open:flex sm:mx-auto sm:max-w-xl md:my-auto md:max-w-lg md:p-6"
    >
      {open && (
        <>
          <PageDim />
          <div ref={panel} tabIndex={-1} className="sheet-up sheet-gentle outline-none flex max-h-[85dvh] w-full flex-col gap-3 overflow-y-auto overscroll-contain rounded-t-2xl bg-background p-4 pb-[calc(1rem+var(--nav-safe))] md:rounded-2xl md:pb-4 text-foreground shadow-xl">
            <DragHandle />
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{t.settings.currencyMore}</h2>
              <button type="button" onClick={dismiss} aria-label={t.common.close} className="size-9 rounded-full text-xl text-muted hover:bg-surface">
                ×
              </button>
            </div>
            <ul className="flex flex-col divide-y divide-muted/15 rounded-xl bg-surface shadow-sm">
              {OTHERS.map((c) => (
                <li key={c}>
                  <button type="button" aria-pressed={value === c} onClick={() => onPick(c)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start">
                    <span className={value === c ? "font-medium" : ""}>{names.of(c)}</span>
                    <span className={value === c ? "font-medium" : "text-muted"}>{signAndCode(c)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </dialog>
  );
}

/** The currency of the cellar's prices. Offered only on the English address. */
export function CurrencyPicker({ cellarId, initial }: { cellarId: string; initial: Currency }) {
  const t = useT();
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function pick(next: Currency) {
    const before = value;
    setValue(next);
    setBusy(true);
    const { error } = await createClient().from("cellars").update({ currency: next }).eq("id", cellarId);
    setBusy(false);
    setFailed(Boolean(error));
    if (error) return setValue(before);
    refreshAfterChange(router);
  }

  return (
    <>
      <CurrencyChoice value={value} disabled={busy} onPick={pick} />
      <p className="text-xs text-muted" role="status">
        {failed ? t.common.saveFailed : t.settings.currencyHint}
      </p>
    </>
  );
}
