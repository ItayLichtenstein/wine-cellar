"use client";

import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorNote } from "@/app/bottle/error-note";
import { inputClass } from "@/app/bottle/details";
import { useT } from "@/i18n/provider";
import { markGuideSeen } from "@/lib/guide-first";
import { OPEN_PLANS, planWindow, type OpenPlan } from "@/lib/open-plan";
import { refreshAfterChange } from "@/lib/own-change";
import { createClient } from "@/lib/supabase/client";
import { useFreshForm } from "@/lib/use-fresh-form";

const TYPES = ["red", "white", "rose", "sparkling", "other"] as const;

/**
 * Five questions, two of them must be answered. Everything else about a
 * bottle (price, grape, place…) waits on its card and in the full form.
 */
export function FirstBottleForm() {
  const [round, saved] = useFreshForm();
  return <Form key={round} onSaved={saved} />;
}

function Form({ onSaved }: { onSaved: () => void }) {
  const router = useRouter();
  const t = useT();
  const f = t.firstBottle;
  const [winery, setWinery] = useState("");
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [type, setType] = useState<(typeof TYPES)[number]>("red");
  const [plan, setPlan] = useState<OpenPlan | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const thisYear = new Date().getFullYear();
    if (!winery.trim() || !name.trim()) return setError(t.bottleForm.needWineryName);
    const vintage = year.trim() ? Number(year) : undefined;
    if (vintage !== undefined && !(Number.isInteger(vintage) && vintage >= 1900 && vintage <= thisYear + 1)) {
      return setError(t.bottleForm.yearRange(thisYear + 1));
    }
    const window = planWindow(plan ?? "unsure", thisYear);
    setSaving(true);
    const { error: rpcError } = await createClient().rpc("add_bottles", {
      p_winery: winery,
      p_name: name,
      p_quantity: 1,
      p_type: type,
      p_year: vintage,
      p_places: [],
      p_rest_status: "unplaced",
      p_drink_from: window.from,
      p_drink_to: window.to,
    });
    if (rpcError) {
      setSaving(false);
      return setError(t.bottleForm.saveFailed);
    }
    onSaved();
    // Someone who tapped before the first page was running never got the mark, and would be sent back there.
    markGuideSeen();
    router.push("/");
    refreshAfterChange(router);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted">{t.bottleForm.winery}</span>
        <input value={winery} onChange={(e) => setWinery(e.target.value)} dir="auto" maxLength={120} required placeholder={f.exampleWinery} className={inputClass} />
      </label>
      <div className="flex gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          <span className="text-muted">{t.bottleForm.wineName}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} dir="auto" maxLength={120} required placeholder={f.exampleName} className={inputClass} />
        </label>
        <label className="flex w-24 flex-col gap-1 text-sm">
          <span className="text-muted">{f.year}</span>
          <input value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" maxLength={4} placeholder={f.optional} className={inputClass} />
        </label>
      </div>
      <Chips label={t.bottleForm.type} options={TYPES.map((v) => [v, t.wineType[v]])} value={type} onPick={setType} />
      <Chips label={f.when} options={OPEN_PLANS.map((v) => [v, f.plans[v]])} value={plan} onPick={setPlan} />
      <ErrorNote message={error} />
      <button type="submit" disabled={saving} className="mt-2 rounded-full bg-accent px-5 py-3 font-medium text-on-accent disabled:opacity-60">
        {saving ? t.bottleForm.saving : f.save}
      </button>
      <Link href="/bottles/new" className="hit-44 self-center text-sm text-muted underline underline-offset-2">
        {f.full}
      </Link>
    </form>
  );
}

function Chips<T extends string>({ label, options, value, onPick }: { label: string; options: [T, string][]; value: T | null; onPick: (v: T) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm text-muted">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, text]) => (
          <label
            key={v}
            className={`cursor-pointer rounded-full border px-4 py-2 text-sm has-[:focus-visible]:outline-2 ${
              v === value ? "border-accent bg-accent font-medium text-on-accent" : "border-muted/40"
            }`}
          >
            <input type="radio" name={label} checked={v === value} onChange={() => onPick(v)} className="sr-only" />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
