"use client";

import { useEnglishSite, useLocale, useT } from "@/i18n/provider";
import { zoneLabel } from "@/lib/zone-label";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFreshForm } from "@/lib/use-fresh-form";
import { FridgePreview } from "@/components/fridge-preview";
import { DeleteFridge } from "./delete-fridge";
import { Stepper } from "./stepper";
import { ARRANGEMENTS, addFront, arrange, arrangementOf, planBottles, type Arrangement, type LevelZone } from "@/lib/shelf-levels";
import type { FridgeView } from "@/lib/fridges";
import { CATALOG, capacityGroups, estimateShelves, type ModelSpec } from "@/lib/fridge-catalog";
import { CATALOG_ABROAD } from "@/lib/fridge-catalog-abroad";
import { createClient } from "@/lib/supabase/client";
import {
  LIMITS,
  SHELF_PRESETS,
  clamp,
  fridgeCapacity,
  frontZone,
  withoutFront,
} from "@/lib/fridge-layout";
import { refreshAfterChange } from "@/lib/own-change";
import { ErrorNote } from "@/app/bottle/error-note";

// When editing, shelves and zones keep their database ids: a kept id means
// "same place, its bottles stay".
type FormShelf = { id?: string; zones: LevelZone[] };

const DEFAULT_ROW = 5;
const makeShelf = (preset: "oneRow" | "twoRows"): FormShelf => SHELF_PRESETS[preset].make(DEFAULT_ROW);

type Kind = FridgeView["kind"];
/** A new fridge starts with 6 shelves of two rows; a cabinet with 4 plain shelves of 5. */
const START: Record<Kind, () => FormShelf[]> = {
  fridge: () => Array.from({ length: 6 }, () => makeShelf("twoRows")),
  cabinet: () => Array.from({ length: 4 }, () => makeShelf("oneRow")),
};
/** The arrangement a shelf added with the counter gets. */
const NEW_SHELF: Record<Kind, () => FormShelf> = { fridge: () => makeShelf("twoRows"), cabinet: () => makeShelf("oneRow") };

const OTHER = "other";
/** The one extra dropdown entry: adds bottles lying across the front. */
const ADD_FRONT = "add-front";

/** The new-fridge form; with `existing` it edits that fridge instead. */
export function NewFridgeForm({ existing }: { existing?: FridgeView }) {
  const [round, saved] = useFreshForm();
  // The layout is part of the key: edited again in the same visit, the form starts from what was saved.
  const layout = existing && JSON.stringify([existing.name, existing.brand, existing.model, existing.kind, existing.shelves.map((s) => s.zones.map((z) => [z.id, z.kind, z.capacity, z.label]))]);
  return <Form key={`${round} ${layout}`} existing={existing} onSaved={saved} />;
}

function Form({ existing, onSaved }: { existing?: FridgeView; onSaved: () => void }) {
  const router = useRouter();
  const locale = useLocale();
  const f = useT().fridgeSetup;
  const englishSite = useEnglishSite();
  const catalog = englishSite ? CATALOG_ABROAD : CATALOG;
  const [kind, setKind] = useState<Kind>(existing?.kind ?? "fridge");
  const [name, setName] = useState(existing?.name ?? f.defaultName);
  const [brand, setBrand] = useState(existing?.brand ?? "");
  const [model, setModel] = useState(existing?.model ?? "");
  const knownBrand = catalog.some((b) => b.brand === existing?.brand);
  // catalog brand, OTHER, or "" (not chosen)
  const [brandChoice, setBrandChoice] = useState(existing?.brand ? (knownBrand ? existing.brand : OTHER) : "");
  const [spec, setSpec] = useState<ModelSpec | null>(null); // the catalog model the layout came from
  // Step 2 of the picker: bottle count first, so the model list stays short.
  const [capacity, setCapacity] = useState<number | null>(
    () => catalog.find((b) => b.brand === existing?.brand)?.models.find((m) => m.model === existing?.model)?.capacity ?? null,
  );
  // The list abroad has only some of each brand's models, so there the model can also be typed.
  const [typedModel, setTypedModel] = useState(englishSite && knownBrand && capacity === null && !!existing?.model);
  const groups = brandChoice && brandChoice !== OTHER ? capacityGroups(brandChoice, catalog) : [];
  const sameCapacity = groups.find((g) => g.capacity === capacity)?.models ?? [];
  const [shelves, setShelves] = useState<FormShelf[]>(() =>
    existing
      ? existing.shelves.map((s) => ({
          id: s.id,
          zones: s.zones.map(({ id, kind, capacity, label }) => ({ id, kind, capacity, label })),
        }))
      : START.fridge(),
  );
  const [confirmed, setConfirmed] = useState(false);
  // Where the bottles of a rearranged shelf go, and how many have no place left.
  const { places, leaving } = planBottles(
    existing?.shelves.flatMap((s) => s.zones) ?? [],
    shelves.map((s) => s.zones),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function setShelfCount(count: number) {
    const n = clamp(count, LIMITS.shelves.min, LIMITS.shelves.max);
    setShelves((prev) =>
      n > prev.length
        ? [...prev, ...Array.from({ length: n - prev.length }, NEW_SHELF[kind])]
        : prev.slice(0, n),
    );
  }

  /** Fridge or cabinet. A new one starts over with that kind's shelves; a cabinet has no brand. */
  function chooseKind(next: Kind) {
    setKind(next);
    if (next === "cabinet") chooseBrand("");
    if (existing) return;
    if (name === f.defaultName || name === f.cabinetName) setName(next === "cabinet" ? f.cabinetName : f.defaultName);
    setShelves(START[next]());
  }

  function chooseBrand(value: string) {
    setBrandChoice(value);
    setSpec(null);
    setModel("");
    setCapacity(null);
    setTypedModel(false);
    setBrand(value === OTHER ? "" : value);
  }

  /** One model with that many bottles is picked at once; several open a short model list. */
  function chooseCapacity(value: string) {
    setTypedModel(value === OTHER);
    const n = value && value !== OTHER ? Number(value) : null;
    setCapacity(n);
    const models = groups.find((g) => g.capacity === n)?.models ?? [];
    if (models.length === 1) chooseModel(models[0]);
    else {
      setSpec(null);
      setModel("");
    }
  }

  /** A catalog model replaces the shelves with its starting layout; everything stays editable. */
  function chooseModel(found: ModelSpec | null) {
    setSpec(found);
    setModel(found?.model ?? "");
    if (found) setShelves(estimateShelves(found));
  }

  function changeZones(index: number, change: (zones: LevelZone[]) => LevelZone[]) {
    setConfirmed(false);
    setShelves((prev) => prev.map((s, i) => (i === index ? { ...s, zones: change(s.zones) } : s)));
  }

  /**
   * The dropdown picks an arrangement; the shelf keeps its bottles and its
   * front row. Its last entry, "+ בקבוקים בחזית", adds that row instead
   * (then it has its own counter; down to 0 removes it).
   */
  function changeArrangement(index: number, value: string) {
    if (value === ADD_FRONT) changeZones(index, addFront);
    else if (value in ARRANGEMENTS) changeZones(index, (zones) => arrange(zones, ARRANGEMENTS[value as Arrangement]));
  }

  function changeCapacity(shelfIndex: number, zoneIndex: number, value: number) {
    setShelves((prev) =>
      prev.map((s, i) => {
        if (i !== shelfIndex) return s;
        // The front row counts down to 0, which removes it.
        if (value < 1 && s.zones[zoneIndex] === frontZone(s.zones)) return { ...s, zones: withoutFront(s.zones) };
        const capacity = clamp(value, LIMITS.capacity.min, LIMITS.capacity.max);
        return { ...s, zones: s.zones.map((z, j) => (j === zoneIndex ? { ...z, capacity } : z)) };
      }),
    );
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError(f.needName);
      return;
    }
    // Moving bottles out of the fridge needs a second, explicit tap.
    if (leaving > 0 && !confirmed) {
      setConfirmed(true);
      return;
    }
    setSaving(true);
    setError(null);

    const supabase = createClient();
    const { data: newId, error: rpcError } = existing
      ? await supabase.rpc("update_fridge", {
          p_fridge_id: existing.id,
          p_name: name,
          p_brand: brand || undefined,
          p_model: model || undefined,
          p_shelves: shelves.map(({ id, zones }) => ({ ...(id && { id }), zones: zones.map(({ id, kind, capacity, label }) => ({ ...(id && { id }), kind, capacity, label })) })),
          p_places: places.length ? places : undefined,
        })
      : await supabase.rpc("create_fridge", {
          p_name: name,
          p_brand: brand || undefined,
          p_model: model || undefined,
          p_shelves: shelves.map(({ zones }) => ({ zones })),
        });

    // The kind is a plain column (RLS: editors update), set after the shelves are saved.
    const fridgeId = existing?.id ?? (newId as string | null);
    const kindError =
      !rpcError && fridgeId && kind !== (existing?.kind ?? "fridge")
        ? (await supabase.from("fridges").update({ kind }).eq("id", fridgeId)).error
        : null;
    if (rpcError || kindError) {
      setSaving(false);
      // Never show database details to the user.
      setError(f.saveFailed);
      return;
    }
    onSaved();
    // Back home on this fridge, not the first one.
    // replace: "back" from there must not lead to the saved form, where a second save made a second fridge.
    router.replace(fridgeId ? `/?fridge=${fridgeId}` : "/");
    refreshAfterChange(router);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-lg font-semibold">{f.details}</legend>
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted">{f.kindLabel}</span>
          <div role="radiogroup" aria-label={f.kindLabel} className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1 shadow-sm">
            {(["fridge", "cabinet"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => chooseKind(k)}
                className={`rounded-lg py-2 text-sm ${kind === k ? "bg-accent font-medium text-on-accent" : "text-muted"}`}
              >
                {f.kinds[k]}
              </button>
            ))}
          </div>
        </div>
        <TextField label={f.name} value={name} onChange={setName} required />
        {kind === "fridge" && (
        <>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted">{f.brand}</span>
            <select value={brandChoice} onChange={(e) => chooseBrand(e.target.value)} className={selectClass}>
              <option value="">{f.pickOptional}</option>
              {catalog.map((b) => (
                <option key={b.brand} value={b.brand}>
                  {b.brand}
                </option>
              ))}
              <option value={OTHER}>{f.otherBrand}</option>
            </select>
          </label>
          {groups.length > 0 && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted">{f.howMany}</span>
              <select value={typedModel ? OTHER : (capacity ?? "")} onChange={(e) => chooseCapacity(e.target.value)} className={selectClass}>
                <option value="">{f.pick}</option>
                {groups.map((g) => (
                  <option key={g.capacity} value={g.capacity}>
                    {g.capacity}{g.models.length > 1 ? f.models(g.models.length) : ""}
                  </option>
                ))}
                {englishSite && <option value={OTHER}>{f.otherModel}</option>}
              </select>
            </label>
          )}
        </div>
        {sameCapacity.length > 1 && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted">{f.model}</span>
            <select
              value={model}
              onChange={(e) => chooseModel(sameCapacity.find((m) => m.model === e.target.value) ?? null)}
              className={selectClass}
            >
              <option value="">{f.pickModel}</option>
              {sameCapacity.map((m) => (
                <option key={m.model} value={m.model}>
                  {m.model}
                </option>
              ))}
            </select>
          </label>
        )}
        {sameCapacity.length === 1 && <p className="text-sm text-muted">{f.modelIs(model)}</p>}
        {brandChoice === OTHER && (
          <div className="grid grid-cols-2 gap-3">
            <TextField label={f.brandName} value={brand} onChange={setBrand} />
            <TextField label={f.modelOptional} value={model} onChange={setModel} />
          </div>
        )}
        {/* A listed brand without catalog models: the model is typed. */}
        {brandChoice && brandChoice !== OTHER && (groups.length === 0 || typedModel) && (
          <TextField label={f.modelOptional} value={model} onChange={setModel} />
        )}
        {spec && (
          <p className="rounded-lg bg-surface px-3 py-2 text-sm text-muted">
            <span className="inline-block">
              {f.perMaker(spec.capacity, spec.shelves, !!spec.bottom)}
            </span>{" "}
            <span className="inline-block">{f.estimate[0]}</span>{" "}
            <span className="inline-block">{f.estimate[1]}</span>{" "}
            {spec.note && <span className="inline-block">({spec.note})</span>}{" "}
            <a href={spec.source} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              {f.modelPage}
            </a>
          </p>
        )}
        </>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-lg font-semibold">{f.shelves}</legend>
        <div className="flex items-center gap-3">
          <span>{f.howManyShelves}</span>
          <Stepper value={shelves.length} onChange={setShelfCount} min={LIMITS.shelves.min} max={LIMITS.shelves.max} />
        </div>
        <p className="text-sm text-muted">
          {f.shelvesHelp}
        </p>

        <ol className="flex flex-col gap-3">
          {shelves.map((shelf, i) => (
            <li key={i} className="flex flex-col gap-2 rounded-xl bg-surface p-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{f.shelf(i + 1)}</span>
                <select
                  aria-label={f.shelfLayout(i + 1)}
                  value={arrangementOf(shelf.zones)}
                  onChange={(e) => changeArrangement(i, e.target.value)}
                  className="max-w-[60%] rounded-lg border border-muted/80 bg-surface px-2 py-1 text-base"
                >
                  {/* An arrangement the list does not offer keeps its own entry, so the select shows the truth. */}
                  {[...new Set([...(Object.keys(ARRANGEMENTS) as Arrangement[]), arrangementOf(shelf.zones)])].map((key) => (
                    <option key={key} value={key}>
                      {f.presets[key]}
                    </option>
                  ))}
                  {!frontZone(shelf.zones) && shelf.zones.length < LIMITS.zonesPerShelf.max && (
                    <option value={ADD_FRONT}>{f.addFront}</option>
                  )}
                </select>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {shelf.zones.map((zone, j) => (
                  <div key={j} className="flex items-center gap-2 text-sm">
                    <span className="text-muted">{zoneLabel(zone.label, locale)}</span>
                    <Stepper
                      value={zone.capacity}
                      onChange={(v) => changeCapacity(i, j, v)}
                      min={zone === frontZone(shelf.zones) ? 0 : LIMITS.capacity.min}
                      max={LIMITS.capacity.max}
                      label={f.zoneOnShelf(zoneLabel(zone.label, locale), i + 1)}
                    />
                  </div>
                ))}
              </div>
              {/* Most fridges repeat one shelf: set the first, then copy it. Only while nothing stands on them. */}
              {i === 0 && !existing && shelves.some((s) => !sameShelf(s.zones, shelf.zones)) && (
                <button
                  type="button"
                  onClick={() => setShelves((prev) => prev.map((s) => ({ ...s, zones: shelf.zones.map((z) => ({ ...z })) })))}
                  className="hit-44 self-start text-sm text-accent underline underline-offset-2"
                >
                  {f.sameForAll}
                </button>
              )}
            </li>
          ))}
        </ol>
      </fieldset>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{f.preview}</h2>
        <p className="text-sm text-muted">
          {f.total(fridgeCapacity(shelves))}
          {spec && fridgeCapacity(shelves) !== spec.capacity ? f.perMakerShort(spec.capacity) : ""}
        </p>
        <FridgePreview shelves={shelves} cabinet={kind === "cabinet"} />
      </section>

      <ErrorNote message={error} />

      {/* On a phone always in view, just above the tab bar; on a computer it ends the form (as in adding bottles). */}
      <div className="sticky bottom-[calc(57px+var(--nav-safe))] z-30 -mx-4 bg-gradient-to-t from-background from-70% to-transparent px-4 pt-4 pb-3 md:static md:bg-none">
      {/* With the button, so it is seen while the shelves are being changed. */}
      {leaving > 0 && (
        <p role="alert" className="mb-2 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <span className="inline-block">
            {f.leaving(leaving)}
          </span>{" "}
          <span className="inline-block">{f.noneDeleted(leaving)}</span>
        </p>
      )}
      <button
        type="submit"
        disabled={saving}
        className="w-full rounded-full bg-accent px-5 py-3 font-medium text-on-accent shadow-md disabled:opacity-60"
      >
        {saving ? f.saving : leaving > 0 && confirmed ? f.yesSave : f.save}
      </button>
      </div>

      {existing && (
        <DeleteFridge id={existing.id} stored={existing.shelves.flatMap((s) => s.zones).reduce((n, z) => n + z.bottles.length, 0)} />
      )}
    </form>
  );
}

/** Same parts with the same room in each. */
const sameShelf = (a: FormShelf["zones"], b: FormShelf["zones"]) =>
  a.length === b.length && a.every((z, i) => z.kind === b[i].kind && z.label === b[i].label && z.capacity === b[i].capacity);

const selectClass = "rounded-lg border border-muted/80 bg-surface px-3 py-2 text-base";

function TextField({
  label,
  value,
  onChange,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-muted">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        dir="auto"
        required={required}
        maxLength={LIMITS.name}
        className="rounded-lg border border-muted/80 bg-surface px-3 py-2 text-base"
      />
    </label>
  );
}
