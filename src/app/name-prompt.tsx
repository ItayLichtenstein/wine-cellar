"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { inputClass } from "@/app/bottle/details";
import { CurrencyChoice } from "@/app/settings/currency-picker";
import type { Currency } from "@/lib/currency";
import { useT } from "@/i18n/provider";
import { createClient } from "@/lib/supabase/client";
import { refreshAfterChange } from "@/lib/own-change";

/**
 * First sign-in: confirm (or type) the name household members and friends
 * will see. Google usually gives a name; if not, the placeholder "משתמש חדש"
 * is replaced here. Shown until the profile has onboarded_at.
 * `newCellarId`: on the English address, an empty cellar also picks its currency.
 */
export function NamePrompt({ userId, initial, newCellarId }: { userId: string; initial: string; newCellarId?: string }) {
  const router = useRouter();
  const t = useT();
  const [name, setName] = useState(initial);
  const [currency, setCurrency] = useState<Currency>("USD");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const supabase = createClient();
    // The currency first: once the name is saved, this form is gone.
    const picked = newCellarId ? await supabase.from("cellars").update({ currency }).eq("id", newCellarId) : null;
    const { error } = picked?.error ? picked : await supabase
      .from("profiles")
      .update({ display_name: name.trim(), onboarded_at: new Date().toISOString() })
      .eq("id", userId);
    setBusy(false);
    if (error) {
      setFailed(true);
      return;
    }
    refreshAfterChange(router);
  }

  return (
    <form onSubmit={save} className="mt-3 flex flex-col gap-2 rounded-xl bg-surface p-4 shadow-sm">
      <label htmlFor="display-name" className="font-medium">
        {t.home.namePrompt.label}
      </label>
      <p className="text-sm text-muted">
        <span className="inline-block">{t.home.namePrompt.text[0]}</span>{" "}
        <span className="inline-block">{t.home.namePrompt.text[1]}</span>
      </p>
      <div className="flex gap-2">
        <input
          id="display-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          dir="auto"
          maxLength={50}
          required
          className={`${inputClass} min-w-0 flex-1`}
        />
        <button type="submit" disabled={busy || !name.trim()} className="rounded-full bg-accent px-4 font-medium text-on-accent disabled:opacity-60">
          {t.common.save}
        </button>
      </div>
      {newCellarId && (
        <>
          <p className="mt-1 font-medium">{t.settings.currency}</p>
          <CurrencyChoice value={currency} disabled={busy} onPick={setCurrency} />
        </>
      )}
      {failed && <p role="alert" className="text-sm text-danger">{t.common.saveFailed}</p>}
    </form>
  );
}
