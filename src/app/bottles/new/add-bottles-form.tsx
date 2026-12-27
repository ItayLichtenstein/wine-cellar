"use client";

import { inCurrency } from "@/lib/currency";
import { useCurrency } from "@/components/currency";
import { attachDraftImage } from "@/lib/draft-image";
import {
  markAiHintSeen,
  readAiHintSeen,
  shouldShowAiHint,
  writeAiHintSeen,
} from "@/lib/ai-hint";
import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { FridgePreview, type Place } from "@/components/fridge-preview";
import { MeaningUnits } from "@/components/meaning-units";
import { clamp } from "@/lib/fridge-layout";
import type { FridgeView } from "@/lib/fridges";
import { useT } from "@/i18n/provider";
import { createClient } from "@/lib/supabase/client";
import { EMPTY_EXTRA, validateExtra, type WineExtra } from "@/lib/wine-extra";
import { inputClass, saveExtra } from "@/app/bottle/details";
import { ErrorNote } from "@/app/bottle/error-note";
import { ExtraFields } from "@/app/bottle/extra-fields";
import { refreshAfterChange } from "@/lib/own-change";
import { useFreshForm } from "@/lib/use-fresh-form";

type WineType =
  | "red"
  | "white"
  | "rose"
  | "orange"
  | "sparkling"
  | "dessert"
  | "fortified"
  | "other";
type Destination = "fridge" | "unplaced" | "in_transit";

// The common three first, the rest under "other". Names come from the dictionary.
const MAIN_TYPES: WineType[] = ["red", "white", "rose"];
const OTHER_TYPES: WineType[] = [
  "orange",
  "sparkling",
  "dessert",
  "fortified",
  "other",
];

const THIS_YEAR = new Date().getFullYear();

export type Prefill = {
  winery: string;
  name: string;
  type: WineType;
  year: number | null;
  quantity?: number;
  price?: number | null;
  drinkFrom?: number | null;
  drinkTo?: number | null;
  extra?: Partial<WineExtra>;
  wishId?: string;
  draftId?: string;
  /** The label photo the AI found for this draft (stored path). */
  image?: string;
  /** Places to start with picked (an AI draft that says where the bottles are). */
  places?: Place[];
  /** An AI draft of bottles ordered that have not arrived yet. */
  onTheWay?: boolean;
  note?: string;
};

type Props = {
  fridges: FridgeView[];
  wines: { winery: string; name: string; type: WineType; inCellar: boolean }[];
  /** No AI yet: after saving, say what a connected AI adds (instead of going straight home). */
  aiConnected?: boolean;
  /** An empty slot tapped on the home page: start with it already picked. */
  initialPlace?: Place;
  /**
   * Pre-filled form: "קניתי" on the wishlist (the wish is removed after
   * saving) or an AI draft (marked approved after saving). This form IS the
   * approval screen for AI drafts: the person checks and fixes every field.
   */
  prefill?: Prefill;
};

export function AddBottlesForm(props: Props) {
  const [round, saved] = useFreshForm();
  return <Form key={round} {...props} onSaved={saved} />;
}

function Form({ fridges, wines, initialPlace, prefill, aiConnected = true, onSaved }: Props & { onSaved: () => void }) {
  const router = useRouter();
  const t = useT();
  const symbol = useCurrency();

  const [winery, setWinery] = useState(prefill?.winery ?? "");
  const [name, setName] = useState(prefill?.name ?? "");
  const [type, setType] = useState<WineType>(prefill?.type ?? "red");
  const [year, setYear] = useState(prefill?.year ? String(prefill.year) : "");
  const [quantity, setQuantity] = useState(prefill?.quantity ?? 1);
  const [paid, setPaid] = useState(prefill?.price ? String(prefill.price) : "");
  const [morePrice, setMorePrice] = useState(false);
  const [regular, setRegular] = useState("");
  const [isGift, setIsGift] = useState(false);
  const [drinkFrom, setDrinkFrom] = useState(
    prefill?.drinkFrom ? String(prefill.drinkFrom) : "",
  );
  const [drinkTo, setDrinkTo] = useState(
    prefill?.drinkTo ? String(prefill.drinkTo) : "",
  );
  // Until the user chooses, it follows the fridges: one may be set up after this page was first opened.
  const [chosen, setDestination] = useState<Destination | null>(prefill?.onTheWay ? "in_transit" : null);
  const destination = chosen ?? (fridges.length ? "fridge" : "unplaced");
  const [picked, setPicked] = useState<Place[]>(
    prefill?.places?.length
      ? prefill.places
      : initialPlace
        ? [initialPlace]
        : [],
  );
  const [extra, setExtra] = useState({ ...EMPTY_EXTRA, ...prefill?.extra });
  const [note, setNote] = useState(prefill?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [savedNoAi, setSavedNoAi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // "In the fridge" with places left to pick: the first press shows the
  // fridge, the second asks before saving bottles outside it.
  const [placeStep, setPlaceStep] = useState<"none" | "shown" | "asking">(
    "none",
  );
  const whereRef = useRef<HTMLFieldSetElement>(null);

  // Autocomplete: wineries in the cellar, and names for the chosen winery.
  const wineries = useMemo(
    () => [...new Set(wines.map((w) => w.winery))],
    [wines],
  );
  const namesForWinery = useMemo(
    () =>
      wines
        .filter((w) => w.winery.toLowerCase() === winery.trim().toLowerCase())
        .map((w) => w.name),
    [wines, winery],
  );
  // Only a wine with bottles in the cellar now is "already in the cellar"
  // (not one that is only in the Wishlist, or whose bottles were all drunk).
  const known = wines.find(
    (w) =>
      w.winery.toLowerCase() === winery.trim().toLowerCase() &&
      w.name.toLowerCase() === name.trim().toLowerCase(),
  );
  const isExistingWine = known?.inCellar ?? false;

  function pick(place: Place) {
    setPlaceStep((s) => (s === "asking" ? "shown" : s));
    setPicked((prev) => {
      const i = prev.findIndex(
        (p) =>
          p.zoneId === place.zoneId && p.slot === place.slot,
      );
      if (i >= 0) return prev.filter((_, k) => k !== i); // tap a picked place again to un-pick it
      if (prev.length >= quantity) return prev; // can't place more bottles than we have
      return [...prev, place];
    });
  }

  function changeQuantity(n: number) {
    const q = clamp(n, 1, 48);
    setQuantity(q);
    setPicked((prev) => prev.slice(0, q));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!winery.trim() || !name.trim()) {
      setError(t.bottleForm.needWineryName);
      return;
    }
    // An empty year means a non-vintage wine (NV); only a typed, wrong year is an error.
    const yearNum = year.trim() ? Number(year) : null;
    if (
      yearNum !== null &&
      !(
        Number.isInteger(yearNum) &&
        yearNum >= 1900 &&
        yearNum <= THIS_YEAR + 1
      )
    ) {
      setError(t.bottleForm.yearRange(THIS_YEAR + 1));
      return;
    }

    const extraProblem = validateExtra(extra, t);
    if (extraProblem) {
      setError(extraProblem);
      return;
    }

    if (leftOver > 0 && placeStep === "none") {
      setPlaceStep("shown");
      whereRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (leftOver > 0 && placeStep === "shown") {
      setPlaceStep("asking");
      return;
    }

    setSaving(true);
    const places = destination === "fridge" ? picked : [];
    const supabase = createClient();
    const { data: ids, error: rpcError } = await supabase.rpc("add_bottles", {
      p_winery: winery,
      p_name: name,
      p_quantity: quantity,
      p_type: type,
      p_year: yearNum ?? undefined,
      p_places: places.map((p) => ({ zone_id: p.zoneId, slot: p.slot })),
      p_rest_status: destination === "in_transit" ? "in_transit" : "unplaced",
      p_paid: paid ? Number(paid) : isGift ? 0 : undefined,
      p_regular: morePrice && regular ? Number(regular) : undefined,
      p_is_gift: isGift,
      p_drink_from: Number(drinkFrom) || undefined,
      p_drink_to: Number(drinkTo) || undefined,
    });

    if (rpcError) {
      setSaving(false);
      setError(
        rpcError.code === "23505"
          ? t.bottleForm.placeTaken
          : t.bottleForm.saveFailed,
      );
      return;
    }
    // Extra details only if something was filled in (same wine + vintage for all new bottles).
    const hasExtra = JSON.stringify(extra) !== JSON.stringify(EMPTY_EXTRA);
    if ((hasExtra || note.trim()) && ids?.length) {
      const { data: v } = await supabase
        .from("bottles")
        .select("vintage_id, wine_vintages(wine_id)")
        .eq("id", ids[0])
        .single();
      const extraOk =
        !hasExtra ||
        (v?.wine_vintages &&
          (await saveExtra(v.wine_vintages.wine_id, v.vintage_id, ids, extra)));
      // The note goes on each new bottle, the way the AI's changes save it.
      const noteOk =
        !note.trim() ||
        (v &&
          !(
            await supabase.rpc("ai_edit_wine", {
              p_vintage_id: v.vintage_id,
              p_bottle_ids: ids,
              p_changes: { note: note.trim() },
            })
          ).error);
      if (!extraOk || !noteOk) {
        setSaving(false);
        setError(t.bottleForm.addExtraFailed);
        return;
      }
    }
    // Bought it: the wish is done. (If this fails the wish just stays.)
    if (prefill?.wishId)
      await supabase.from("wishlist_items").delete().eq("id", prefill.wishId);
    // Approved: the draft leaves the waiting list.
    if (prefill?.draftId) {
      if (prefill.image && ids?.length)
        await attachDraftImage(supabase, ids[0], prefill.image);
      await supabase
        .from("drafts")
        .update({ status: "approved", decided_at: new Date().toISOString() })
        .eq("id", prefill.draftId);
    }
    onSaved();
    if (!aiConnected) {
      const seen = readAiHintSeen();
      const now = Date.now();
      if (shouldShowAiHint(seen, now)) {
        writeAiHintSeen(markAiHintSeen(seen, now));
        setSavedNoAi(true);
        return;
      }
    }
    router.push("/");
    refreshAfterChange(router);
  }

  if (savedNoAi) {
    return (
      <section className="flex flex-col items-center gap-4 py-8 text-center">
        <h2 className="text-2xl font-bold">{t.bottleForm.savedTitle} 🍷</h2>
        <div className="flex w-full flex-col gap-2">
          {/* A full page load on purpose: an empty form, with this bottle's place already taken. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/bottles/new" className="rounded-full bg-accent px-4 py-3 font-medium text-on-accent">
            {t.bottleForm.savedAnother}
          </a>
          <Link
            href="/"
            onClick={() => refreshAfterChange(router)}
            className="rounded-full border border-muted/40 px-4 py-3"
          >
            {t.bottleForm.savedToFridge}
          </Link>
        </div>
        <p className="mt-4 text-sm text-muted">
          <MeaningUnits text={t.bottleForm.savedAiHint} />
        </p>
        <Link href="/ai" className="text-sm text-accent underline underline-offset-2">
          {t.bottleForm.savedConnect}
        </Link>
      </section>
    );
  }

  const leftOver = destination === "fridge" ? quantity - picked.length : 0;

  return (
    <form onSubmit={save} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-lg font-semibold">
          {t.bottleForm.whichWine}
        </legend>
        <Field label={t.bottleForm.winery}>
          <input
            value={winery}
            onChange={(e) => setWinery(e.target.value)}
            dir="auto"
            list="wineries"
            maxLength={120}
            required
            className={inputClass}
          />
          <datalist id="wineries">
            {wineries.map((w) => (
              <option key={w} value={w} />
            ))}
          </datalist>
        </Field>
        <Field label={t.bottleForm.wineName}>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            dir="auto"
            list="wine-names"
            maxLength={120}
            required
            className={inputClass}
          />
          <datalist id="wine-names">
            {namesForWinery.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </Field>
        {isExistingWine ? (
          <p className="text-sm text-muted">{t.bottleForm.existingWine}</p>
        ) : (
          <Field label={t.bottleForm.type}>
            {/* A known wine keeps its type (the save ignores a new one), so show it, locked. */}
            <select
              value={known?.type ?? type}
              disabled={!!known}
              onChange={(e) => setType(e.target.value as WineType)}
              className={`${inputClass} disabled:opacity-60`}
            >
              {MAIN_TYPES.map((v) => (
                <option key={v} value={v}>
                  {t.wineType[v]}
                </option>
              ))}
              <optgroup label={t.bottleForm.other}>
                {OTHER_TYPES.map((v) => (
                  <option key={v} value={v}>
                    {t.wineType[v]}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>
        )}
        <div className="flex items-end gap-3">
          <Field label={t.bottleForm.vintage}>
            <input
              value={year}
              onChange={(e) => setYear(e.target.value)}
              inputMode="numeric"
              maxLength={4}
              className={`${inputClass} w-24`}
            />
          </Field>
          <span className="pb-2 text-sm text-muted">
            {year.trim() ? "" : t.bottleForm.noVintage}
          </span>
        </div>
        <ExtraFields value={extra} onChange={setExtra} />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-lg font-semibold">
          {t.bottleForm.howMany}
        </legend>
        <div className="flex items-center gap-3">
          <span>{t.bottleForm.quantity}</span>
          <Stepper
            value={quantity}
            onChange={changeQuantity}
            min={1}
            max={48}
          />
        </div>
        <Field label={inCurrency(t.bottleForm.paidOptional, symbol)}>
          <input
            value={paid}
            onChange={(e) => setPaid(e.target.value)}
            inputMode="decimal"
            className={`${inputClass} w-32`}
          />
        </Field>
        {!morePrice ? (
          <button
            type="button"
            onClick={() => setMorePrice(true)}
            className="self-start text-sm underline underline-offset-2"
          >
            {t.bottleForm.dealOrGift}
          </button>
        ) : (
          <div className="flex flex-wrap items-end gap-4">
            <Field label={inCurrency(t.bottleForm.regular, symbol)}>
              <input
                value={regular}
                onChange={(e) => setRegular(e.target.value)}
                inputMode="decimal"
                className={`${inputClass} w-32`}
              />
            </Field>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input
                type="checkbox"
                checked={isGift}
                onChange={(e) => setIsGift(e.target.checked)}
              />
              {t.bottleForm.gotAsGift}
            </label>
          </div>
        )}
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">
            {t.bottleForm.drinkWindowOptional}
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t.bottleForm.fromYear}>
              <input
                value={drinkFrom}
                onChange={(e) => setDrinkFrom(e.target.value)}
                inputMode="numeric"
                maxLength={4}
                className={`${inputClass} w-24`}
              />
            </Field>
            <Field label={t.bottleForm.toYear}>
              <input
                value={drinkTo}
                onChange={(e) => setDrinkTo(e.target.value)}
                inputMode="numeric"
                maxLength={4}
                className={`${inputClass} w-24`}
              />
            </Field>
          </div>
        </div>
        <Field label={t.bottleForm.note}>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            dir="auto"
            rows={2}
            maxLength={1000}
            className={inputClass}
          />
        </Field>
      </fieldset>

      <fieldset ref={whereRef} className="flex scroll-mt-4 flex-col gap-3">
        <legend className="mb-2 text-lg font-semibold">
          {t.bottleForm.where(quantity)}
        </legend>
        {/* A choice, not an action: radio options in one row. Saving is only the button at the bottom. */}
        <div
          role="radiogroup"
          aria-label={t.bottleForm.location}
          className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-surface p-1 text-sm shadow-sm"
        >
          {fridges.length > 0 && (
            <Choice
              value="fridge"
              current={destination}
              onChange={setDestination}
              label={t.bottleForm.inFridge}
            />
          )}
          <Choice
            value="unplaced"
            current={destination}
            onChange={setDestination}
            label={t.bottleForm.outside}
          />
          <Choice
            value="in_transit"
            current={destination}
            onChange={setDestination}
            label={t.bottleForm.inTransit}
          />
        </div>

        {destination === "fridge" && (
          <>
            {/* Stands out after a save press with places still to pick. */}
            <p
              className={`text-sm ${placeStep !== "none" && leftOver > 0 ? "font-semibold text-accent" : "text-muted"}`}
            >
              <span className="inline-block">
                {t.bottleForm.pickPlaces(picked.length, quantity)}
              </span>{" "}
              <span className="inline-block">{t.bottleForm.tapAgain}</span>
            </p>
            {/* Its own line: a separate fact, not the end of the "tap" sentence. */}
            {leftOver > 0 && (
              <p className="text-sm text-muted">
                {t.bottleForm.leftOver(leftOver)}
              </p>
            )}
            {picked.length > 0 && (
              <button
                type="button"
                onClick={() => setPicked([])}
                className="self-start text-sm underline underline-offset-2"
              >
                {t.bottleForm.clearPicks}
              </button>
            )}
            {fridges.map((f) => (
              <div key={f.id} className="flex flex-col gap-1">
                {fridges.length > 1 && (
                  <h3 className="font-medium">{f.name}</h3>
                )}
                <FridgePreview
                  shelves={f.shelves}
                  cabinet={f.kind === "cabinet"}
                  onPick={pick}
                  picked={picked}
                />
              </div>
            ))}
          </>
        )}
      </fieldset>

      <ErrorNote message={error} />

      {/* On a phone always in view, just above the tab bar; on a computer it ends the form. Nothing is saved until this is pressed. */}
      <div className="sticky bottom-[calc(57px+var(--nav-safe))] z-30 -mx-4 bg-gradient-to-t from-background from-70% to-transparent px-4 pt-4 pb-3 md:static md:bg-none">
        {placeStep === "asking" && leftOver > 0 && (
          <div
            role="alert"
            className="mb-2 flex flex-col gap-2 rounded-2xl bg-surface p-4 text-sm shadow-lg"
          >
            <p className="font-medium">
              {t.bottleForm.outsideAsk(leftOver, leftOver === quantity)}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="rounded-full bg-accent px-4 py-2 font-medium text-on-accent"
              >
                {t.bottleForm.outsideYes}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaceStep("shown");
                  whereRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                  });
                }}
                className="rounded-full border border-muted/40 px-4 py-2"
              >
                {t.bottleForm.outsideNo}
              </button>
            </div>
          </div>
        )}
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-full bg-accent px-5 py-3 font-medium text-on-accent shadow-md disabled:opacity-60"
        >
          {saving
            ? t.bottleForm.saving
            : t.bottleForm.saveLabel(quantity, destination)}
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-muted">{label}</span>
      {children}
    </label>
  );
}

function Choice({
  value,
  current,
  onChange,
  label,
}: {
  value: Destination;
  current: Destination;
  onChange: (d: Destination) => void;
  label: string;
}) {
  const on = value === current;
  return (
    <label
      className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-center has-[:focus-visible]:outline-2 ${
        on
          ? "bg-background font-medium text-foreground shadow-sm"
          : "text-muted"
      }`}
    >
      <input
        type="radio"
        name="destination"
        checked={on}
        onChange={() => onChange(value)}
        className="size-3.5 shrink-0 accent-[var(--accent)]"
      />
      {label}
    </label>
  );
}

function Stepper({
  value,
  onChange,
  min,
  max,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
}) {
  const t = useT();
  const button =
    "size-9 rounded-full border border-muted/40 text-lg leading-none disabled:opacity-40";
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        className={button}
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        aria-label={t.bottleForm.less}
      >
        −
      </button>
      <span className="w-6 text-center tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className={button}
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label={t.bottleForm.more}
      >
        +
      </button>
    </span>
  );
}
