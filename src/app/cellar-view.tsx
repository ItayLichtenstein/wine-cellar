"use client";

import { textDir } from "@/lib/text-dir";
import Link from "next/link";
import { useBackToClose } from "@/lib/use-back-to-close";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FridgePreview, type Place } from "@/components/fridge-preview";
import { MeaningUnits } from "@/components/meaning-units";
import { useDragToMove } from "@/components/drag-to-move";
import type { ListRow } from "@/lib/bottle-list";
import { DRINK_STATES, DRINK_STATE_ORDER } from "@/lib/drink-state";
import { bottlesIn, fridgeCapacity } from "@/lib/fridge-layout";
import type { FridgeView, LooseBottle } from "@/lib/fridges";
import { applyMove } from "@/lib/optimistic-move";
import { useClosedThisVisit } from "./use-closed-this-visit";
import { useT } from "@/i18n/provider";
import { createClient } from "@/lib/supabase/client";
import { BottleSheet, type SheetPreview } from "./bottle-sheet";
import { prefetchBottleDetails } from "./bottle/details";
import { useFridgeView } from "./use-fridge-view";
import { refreshAfterChange } from "@/lib/own-change";
import { ErrorNote } from "@/app/bottle/error-note";

/**
 * The interactive part of the home page:
 * tap a bottle → its card; "move" → tap a new place (an occupied slot swaps).
 */
export function CellarView({
  fridges: serverFridges,
  loose,
  drinkNow,
  canEdit = true,
  sheet,
  openFridge,
}: {
  fridges: FridgeView[];
  loose: LooseBottle[];
  drinkNow: ListRow[];
  /** false for a viewer: no "add here" on empty slots. */
  canEdit?: boolean;
  /** The fridge to show first (one just set up or edited); else the first one. */
  openFridge?: string;
  /**
   * What opens when a bottle is tapped. Default: the full bottle card (reads
   * the database as the signed-in user). The guest page passes its own,
   * built from the data it already has.
   */
  sheet?: (bottleId: string, close: () => void) => React.ReactNode;
}) {
  const router = useRouter();
  const t = useT();
  const [openId, setOpenId] = useState<string | null>(null);
  const closeSheet = useBackToClose(openId !== null, () => setOpenId(null));
  const [movingId, setMovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useFridgeView();
  // A move shows at once (applyMove), before the server answers; the fresh
  // data from the refresh replaces it. A failed move puts things back.
  const [pending, setPending] = useState<{ bottleId: string; place: Place } | null>(null);
  const [seen, setSeen] = useState(serverFridges);
  if (seen !== serverFridges) {
    setSeen(serverFridges);
    setPending(null);
  }
  const fridges = pending ? applyMove(serverFridges, pending.bottleId, pending.place) : serverFridges;
  // Several fridges: one at a time, with tabs (a long page of fridges is
  // hard to use on a phone). A moved bottle can still go to another fridge.
  const [fridgeId, setFridgeId] = useState<string | null>(fridges.some((f) => f.id === openFridge) ? (openFridge ?? null) : null);
  const shown = fridges.length > 1 ? fridges.filter((f) => f.id === (fridgeId ?? fridges[0].id)) : fridges;

  function refresh() {
    setMovingId(null);
    // Close the sheet through "back" (its history entry goes too), then reload the data.
    if (openId !== null && window.history.state?.sheet) {
      window.addEventListener("popstate", () => refreshAfterChange(router), { once: true });
      closeSheet();
    } else {
      setOpenId(null);
      refreshAfterChange(router);
    }
  }

  async function moveTo(place: Place | null, bottleId = movingId) {
    if (!bottleId) return;
    setError(null);
    if (place) {
      setPending({ bottleId, place });
      setMovingId(null);
    }
    const { error: rpcError } = await createClient().rpc("move_bottle", {
      p_bottle_id: bottleId,
      p_zone_id: place?.zoneId as string, // null = out of the fridge
      p_slot: place?.slot ?? undefined,
    });
    if (rpcError) {
      setPending(null);
      setError(rpcError.code === "23514" ? t.cellar.noRoom : t.cellar.moveFailed);
      return;
    }
    refresh();
  }

  // Long-press a bottle and drag it to another place (drag-to-move.tsx).
  const fridgesRef = useRef<HTMLDivElement>(null);
  useDragToMove(fridgesRef, canEdit && !movingId && !sheet, (bottleId, place) => void moveTo(place, bottleId));

  const unplaced = loose.filter((b) => b.status === "unplaced");
  const hasBottles =
    loose.length > 0 || fridges.some((f) => f.shelves.some((s) => s.zones.some((z) => z.bottles.length > 0)));
  const inTransit = loose.filter((b) => b.status === "in_transit");

  return (
    <>
      {movingId && (
        // Just above the bottom navigation (about 57px tall), so the page stays where it is
        // and the fridge stays in view while picking the new place.
        <div className="fixed inset-x-0 bottom-[calc(4rem+var(--nav-safe))] z-30 mx-auto max-w-xl px-4 md:start-56 md:bottom-6">
          <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-accent px-4 py-3 text-on-accent shadow-lg">
            <span className="font-medium">
              <MeaningUnits text={t.cellar.moving} />
            </span>
            <span className="flex gap-2 text-sm">
              {/* Only a bottle in a fridge can be taken out of it. */}
              {!loose.some((b) => b.id === movingId) && (
                <button type="button" onClick={() => moveTo(null)} className="underline underline-offset-2">
                  {t.cellar.takeOut}
                </button>
              )}
              <button type="button" onClick={() => setMovingId(null)} className="underline underline-offset-2">
                {t.cellar.cancel}
              </button>
            </span>
          </div>
        </div>
      )}
      <ErrorNote message={error} />

      {/* On a phone "what to drink now" sits above the fridge; on a wide screen
          it is a column beside it (decision 5ב), so the fridge stays near the top. */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-8">
      {/* Stays while moving, so the fridge below does not jump up. */}
      {drinkNow.length > 0 && (
        <div className="lg:sticky lg:top-8 lg:col-start-2 lg:row-start-1">
          <DrinkNow rows={drinkNow} onOpen={(id) => !movingId && setOpenId(id)} />
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-1">

      <div className="flex items-center justify-end">
        {/* One on/off button: labels are on unless the user turns them off. */}
        <button
          type="button"
          onClick={() => setView(view === "labels" ? "dots" : "labels")}
          aria-pressed={view === "labels"}
          className={`hit-44 rounded-full border px-3 py-1 text-sm ${
            view === "labels" ? "border-accent bg-accent text-on-accent" : "border-muted/40 text-muted"
          }`}
        >
          {t.cellar.showLabels}
        </button>
      </div>

      {fridges.length > 1 && (
        // Scrolls sideways only. py-2 holds the buttons' 44px tap area (hit-44),
        // which stuck out of the row and made it scroll up and down (user, 8 Dec).
        <div role="tablist" aria-label={t.cellar.fridges} className="-my-2 flex gap-1 overflow-x-auto overflow-y-hidden py-2">
          {fridges.map((f) => {
            const on = f.id === (fridgeId ?? fridges[0].id);
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setFridgeId(f.id)}
                className={`hit-44 shrink-0 rounded-full border px-3 py-1 text-sm ${on ? "border-accent bg-accent text-on-accent" : "border-muted/40"}`}
              >
                <span dir="auto">{f.name}</span>
              </button>
            );
          })}
        </div>
      )}

      <div ref={fridgesRef} className="flex flex-col gap-6">
      {shown.map((fridge) => (
        <article key={fridge.id} className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">{fridge.name}</h2>
            <span className="text-sm text-muted">
              {/* How full it is matters to the household, not to visitors. */}
              {[
                [fridge.brand, fridge.model].filter(Boolean).join(" "),
                canEdit ? t.cellar.placesTaken(bottlesIn(fridge.shelves), fridgeCapacity(fridge.shelves)) : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
          <FridgePreview
            shelves={fridge.shelves}
            cabinet={fridge.kind === "cabinet"}
            view={view}
            hideEmpty={!canEdit}
            activeBottleId={movingId ?? undefined}
            // Moving: an empty place is the target. Otherwise: add a bottle right there.
            onPick={
              canEdit
                ? (p) =>
                    movingId
                      ? moveTo(p)
                      : router.push(`/bottles/new?zone=${p.zoneId}${p.slot === null ? "" : `&slot=${p.slot}`}`)
                : undefined
            }
            onBottlePress={(id) => !movingId && prefetchBottleDetails(id)}
            onBottleClick={(bottle, place) => {
              if (!movingId) setOpenId(bottle.id);
              else if (bottle.id !== movingId) moveTo(place); // swap
            }}
          />
        </article>
      ))}
      </div>

      <LooseList title={t.cellar.outside} bottles={unplaced} onOpen={setOpenId} />
      <LooseList title={t.cellar.inTransit} bottles={inTransit} onOpen={setOpenId} />

      {/* Wherever the fridge is drawn (home, a friend's cellar, a view link), so are the colors' meanings. */}
      {hasBottles && <Legend />}

      {/* An empty cellar of one's own: offer to bring an existing list (spec: "ייבוא מקובץ"). */}
      {!hasBottles && canEdit && !sheet && fridges.length > 0 && (
        <Link href="/import" className="self-start text-sm text-muted underline underline-offset-2">
          {t.importer.emptyCellar}
        </Link>
      )}

      </div>
      </div>

      {/* Room for the banner, so the lowest shelves can still be reached. */}
      {movingId && <div className="h-24" aria-hidden="true" />}
      {openId && sheet && sheet(openId, closeSheet)}
      {openId && !sheet && (
        <BottleSheet
          bottleId={openId}
          preview={previewOf(openId, fridges, loose, drinkNow)}
          onClose={closeSheet}
          onMove={() => {
            setMovingId(openId);
            closeSheet();
          }}
          onChanged={refresh}
        />
      )}
    </>
  );
}

/** What the page already has about a bottle, so its card shows at once. */
function previewOf(id: string, fridges: FridgeView[], loose: LooseBottle[], drinkNow: ListRow[]): SheetPreview | null {
  for (const f of fridges)
    for (const s of f.shelves)
      for (const z of s.zones) {
        const b = z.bottles.find((x) => x.id === id);
        if (b) return { winery: b.winery, name: b.label, year: b.year, thumb: b.thumb };
      }
  const l = loose.find((x) => x.id === id);
  if (l) return { winery: l.winery, name: l.name, year: l.year, thumb: null };
  for (const row of drinkNow) {
    const b = row.bottles.find((x) => x.id === id);
    if (b) return { winery: b.winery, name: b.name, year: b.year, thumb: null };
  }
  return null;
}

function LooseList({ title, bottles, onOpen }: { title: string; bottles: LooseBottle[]; onOpen: (id: string) => void }) {
  if (bottles.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">
        {title} <span className="text-sm font-normal text-muted">({bottles.length})</span>
      </h2>
      <ul className="flex flex-col divide-y divide-muted/20 rounded-xl bg-surface shadow-sm">
        {bottles.map((b) => (
          <li key={b.id}>
            <button type="button" onPointerDown={() => prefetchBottleDetails(b.id)} onClick={() => onOpen(b.id)} className="flex w-full items-center gap-3 px-4 py-3 text-start">
              <span
                className="rounded-sm px-1 text-xs font-bold leading-5 text-black tabular-nums"
                style={{ backgroundColor: DRINK_STATES[b.state].color }}
              >
                {b.year ?? "NV"}
              </span>
              <span className="flex-1">{b.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "What to drink now": the 3 most urgent wines, above the fridge (spec). Can be closed until the next visit. */
function DrinkNow({ rows, onOpen }: { rows: ListRow[]; onOpen: (id: string) => void }) {
  const t = useT();
  const [closed, close] = useClosedThisVisit("drink-now-closed-this-visit");
  if (closed) return null;
  return (
    <section className="flex flex-col gap-2" aria-labelledby="drink-now">
      <div className="flex items-center justify-between gap-2">
        <h2 id="drink-now" className="text-lg font-semibold">
          {t.cellar.drinkNow}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label={t.aiCard.closeForVisit}
          className="flex size-7 items-center justify-center rounded-full border border-muted/30 text-muted hover:text-foreground"
        >
          ×
        </button>
      </div>
      <ul className="grid grid-cols-3 gap-2 lg:grid-cols-1">
        {rows.map(({ key, first: b, bottles }) => (
          <li key={key}>
            <button
              type="button"
              onPointerDown={() => prefetchBottleDetails(b.id)}
              onClick={() => onOpen(b.id)}
              className="flex h-full w-full flex-col items-start gap-1 rounded-xl bg-surface p-2 text-start shadow-sm"
            >
              <span
                className="rounded-sm px-1 text-xs font-bold leading-5 text-black tabular-nums"
                style={{ backgroundColor: DRINK_STATES[b.state].color }}
              >
                {b.year ?? "NV"}
              </span>
              {/* Hebrew on the right, English on the left, whatever the app's language. */}
              <span dir={textDir(b.name)} style={{ textAlign: textDir(b.name) === "rtl" ? "right" : "left" }} className="line-clamp-2 w-full text-sm leading-tight">
                {b.name}
              </span>
              {/* A name like "Cabernet Sauvignon" means little without its winery. */}
              <span dir={textDir(b.winery)} style={{ textAlign: textDir(b.winery) === "rtl" ? "right" : "left" }} className="line-clamp-1 w-full text-xs text-muted">
                {b.winery}
              </span>
              <span className="text-xs text-muted">
                {t.drinkState[b.state]}
                {bottles.length > 1 && (
                  <>
                    {" · "}
                    <span dir="ltr">×{bottles.length}</span>
                  </>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What the year-badge colors mean. */
function Legend() {
  const t = useT();
  // One state per line: the names are long, and a mix of one and two per line looked messy.
  return (
    <ul className="flex flex-col gap-1 text-xs text-muted" aria-label={t.home.legend}>
      {DRINK_STATE_ORDER.filter((s) => s !== "none").map((s) => (
        <li key={s} className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm" style={{ backgroundColor: DRINK_STATES[s].color }} aria-hidden="true" />
          {t.drinkState[s]}
        </li>
      ))}
    </ul>
  );
}
