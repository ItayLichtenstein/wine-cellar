"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/i18n/provider";
import { CURRENCIES, type Currency } from "@/lib/currency";
import { refreshAfterChange } from "@/lib/own-change";
import { createClient } from "@/lib/supabase/client";

/** The choice itself, for settings and for the first sign-in. */
export function CurrencyChoice({ value, disabled, onPick }: { value: Currency; disabled?: boolean; onPick: (c: Currency) => void }) {
  const t = useT();
  return (
    <div role="radiogroup" aria-label={t.settings.currency} className="grid grid-cols-4 gap-1 rounded-xl bg-surface p-1 shadow-sm">
      {(Object.keys(CURRENCIES) as Currency[]).map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          disabled={disabled}
          onClick={() => onPick(c)}
          className={`rounded-lg py-2 text-sm ${value === c ? "bg-accent font-medium text-on-accent" : "text-muted"}`}
        >
          {CURRENCIES[c]} {c}
        </button>
      ))}
    </div>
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
