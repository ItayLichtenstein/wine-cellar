"use client";

import { useT } from "@/i18n/provider";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FridgePreview } from "@/components/fridge-preview";
import { DeleteFridge } from "./delete-fridge";
import { Stepper } from "./stepper";
import { ShelfCounters } from "./shelf-counters";
import { addFront, hasLevels, planBottles, setLevels, setParts, shelfParts, type LevelZone } from "@/lib/shelf-levels";
import type { FridgeView } from "@/lib/fridges";
import { CATALOG, capacityGroups, estimateShelves, type ModelSpec } from "@/lib/fridge-catalog";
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

/** Which dropdown entry a shelf matches: how many parts deep it is. */
function depthOf(zones: LevelZone[]): "one" | "two" | "old" {
  if (!hasLevels(zones)) return "old";
  return shelfParts(withoutFront(zones)).length === 1 ? "one" : "two";
}

/** The new-fridge form; with `existing` it edits that fridge instead. */
export function NewFridgeForm({ existing }: { existing?: FridgeView }) {
  const router = useRouter();
  const f = useT().fridgeSetup;
  const [kind, setKind] = useState<Kind>(existing?.kind ?? "fridge");
  const [name, setName] = useState(existing?.name ?? f.defaultName);
  const [brand, setBrand] = useState(existing?.brand ?? "");
  const [model, setModel] = useState(existing?.model ?? "");
  const knownBrand = CATALOG.some((b) => b.brand === existing?.brand);
  // catalog brand, OTHER, or "" (not chosen)
  const [brandChoice, setBrandChoice] = useState(existing?.brand ? (knownBrand ? existing.brand : OTHER) : "");
  const [spec, setSpec] = useState<ModelSpec | null>(null); // the catalog model the layout came from
  // Step 2 of the picker: bottle count first, so the model list stays short.
  const [capacity, setCapacity] = useState<number | null>(
    () => CATALOG.find((b) => b.brand === existing?.brand)?.models.find((m) => m.model === existing?.model)?.capacity ?? null,
  );
  const groups = brandChoice && brandChoice !== OTHER ? capacityGroups(brandChoice) : [];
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
    setBrand(value === OTHER ? "" : value);
  }

  /** One model with that many bottles is picked at once; several open a short model list. */
  function chooseCapacity(value: string) {
    const n = value ? Number(value) : null;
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
   * The dropdown picks one row deep or two. Its last entry, "+ בקבוקים
   * בחזית", adds the front row instead (then it has its own counter; down to
   * 0 removes it).
   */
  function changeDepth(index: number, value: string) {
    if (value === ADD_FRONT) return changeZones(index, addFront);
    changeZones(index, (zones) => {
      if (hasLevels(zones)) return setParts(zones, value === "one" ? 1 : 2);
      // An old shelf type starts over as rows; its bottles move to them while there is room.
      const front = frontZone(zones);
      const gone = withoutFront(zones);
      const rows: LevelZone[] = [...SHELF_PRESETS[value === "one" ? "oneRow" : "twoRows"].make(DEFAULT_ROW).zones];
      rows[rows.length - 1] = { ...rows[rows.length - 1], from: gone.flatMap((z) => (z.id ? [z.id] : [])) };
      return front ? [...rows, front] : rows;
    });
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
    // Back home on this fridge, not the first one.
    router.push(fridgeId ? `/?fridge=${fridgeId}` : "/");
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
              {CATALOG.map((b) => (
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
              <select value={capacity ?? ""} onChange={(e) => chooseCapacity(e.target.value)} className={selectClass}>
                <option value="">{f.pick}</option>
                {groups.map((g) => (
                  <option key={g.capacity} value={g.capacity}>
                    {g.capacity}{g.models.length > 1 ? f.models(g.models.length) : ""}
                  </option>
                ))}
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
        {brandChoice && brandChoice !== OTHER && groups.length === 0 && (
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
                  value={depthOf(shelf.zones)}
                  onChange={(e) => changeDepth(i, e.target.value)}
                  className="max-w-[60%] rounded-lg border border-muted/80 bg-surface px-2 py-1 text-base"
                >
                  <option value="one">{f.depth.one}</option>
                  {(depthOf(shelf.zones) !== "one" || shelf.zones.length < LIMITS.zonesPerShelf.max) && <option value="two">{f.depth.two}</option>}
                  {/* An old shelf type keeps its own entry, so the select shows the truth. */}
                  {depthOf(shelf.zones) === "old" && <option value="old">{f.depth.old}</option>}
                  {!frontZone(shelf.zones) && shelf.zones.length < LIMITS.zonesPerShelf.max && (
                    <option value={ADD_FRONT}>{f.addFront}</option>
                  )}
                </select>
              </div>
              <ShelfCounters
                zones={shelf.zones}
                shelfNo={i + 1}
                onLevels={(part, n) => changeZones(i, (zones) => setLevels(zones, part, n))}
                onCapacity={(zone, n) => changeCapacity(i, zone, n)}
              />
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

      {leaving > 0 && (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <span className="inline-block">
            {f.leaving(leaving)}
          </span>{" "}
          <span className="inline-block">{f.noneDeleted(leaving)}</span>
        </p>
      )}

      {/* Always in view, just above the tab bar (as in adding bottles). */}
      <div className="sticky bottom-[calc(57px+var(--nav-safe))] z-30 -mx-4 bg-gradient-to-t from-background from-70% to-transparent px-4 pt-4 pb-3">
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
