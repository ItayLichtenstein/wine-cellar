"use client";

import { useState } from "react";
import { preload } from "react-dom";
import { frontZone, type Zone } from "@/lib/fridge-layout";
import { levelOffsets, shelfParts } from "@/lib/shelf-levels";
import { slotLabel } from "@/lib/slot-label";
import { DRINK_STATES } from "@/lib/drink-state";
import type { PlacedBottle } from "@/lib/fridges";
import { useLocale, useT } from "@/i18n/provider";
import { zoneLabel } from "@/lib/zone-label";

/** A zone as drawn: from the setup form (no id/bottles) or from the database. */
type DrawnZone = Zone & { id?: string; bottles?: PlacedBottle[] };

/** A place the user picked: a row slot, or a stack (slot = null). */
export type Place = { zoneId: string; slot: number | null };

/** "labels": wine name + year in each slot (the default). "dots": year only, compact. */
export type FridgeViewMode = "labels" | "dots";

// Half a slot plus half the gap, per view: shifts the shorter of two
// staggered rows so each of its bottles sits between two of the other row
// (bottles on a shelf lie head to tail, 5 at the back and 4 in front), and
// each level of a pile into the grooves of the one below.
const HALF_STEP: Record<FridgeViewMode, string> = {
  labels: "[--half:1.625rem] sm:[--half:2.125rem]", // (3rem + 0.25rem) / 2, (4rem + 0.25rem) / 2
  dots: "[--half:1.25rem] sm:[--half:1.5rem]", //      (2.25rem + 0.25rem) / 2, (2.75rem + 0.25rem) / 2
};

/** Two rows on a shelf where one is shorter by exactly one: the index of the shorter, which is shifted half a slot. */
export function staggeredZone(zones: { kind: string; capacity: number }[]): number | null {
  if (zones.length !== 2 || zones.some((z) => z.kind !== "row")) return null;
  const diff = zones[0].capacity - zones[1].capacity;
  if (Math.abs(diff) !== 1) return null;
  return diff < 0 ? 0 : 1;
}

type ZoneDrawing = { shift: number; /** Empty room after a level, in half slots: a pile's levels are equally wide, so on a narrow phone they shrink together. */ tail?: number; layer?: "upper" | "lower"; newPart: boolean };

/** How each zone of a shelf is drawn: its shift in half slots, and its place in a pile. */
export function shelfDrawing(zones: { kind: string; capacity: number; label?: string }[]): ZoneDrawing[] {
  const staggered = staggeredZone(zones);
  const drawn = shelfParts(zones).flatMap((part, p): ZoneDrawing[] => {
    if (zones[part[0]].kind === "row") return [{ shift: staggered === part[0] ? 1 : 0, newPart: false }];
    const offsets = levelOffsets(part.map((i) => zones[i].capacity));
    // "lower" = any level resting under another one. A dashed line sets a pile apart from what is behind it.
    return part.map((_, i) => ({ shift: offsets[i], layer: i === 0 ? "upper" : "lower", newPart: i === 0 && p > 0 }));
  });
  const end = (d: ZoneDrawing, j: number) => d.shift + 2 * zones[j].capacity;
  const width = Math.max(0, ...drawn.map((d, j) => (d.layer ? end(d, j) : 0)));
  return drawn.map((d, j) => (d.layer ? { ...d, tail: width - end(d, j) } : d));
}

// Slot size per view. On a phone labels are 3rem wide so 5 slots still fit
// a row; from the sm breakpoint (640px) there is room for bigger slots.
const SLOT_SHAPE: Record<FridgeViewMode, string> = {
  labels: "h-14 w-12 sm:h-20 sm:w-16 rounded-lg", // portrait, like a label
  dots: "size-9 sm:size-11 rounded-full",
};

type Props = {
  shelves: { zones: DrawnZone[] }[];
  /** When set, empty slots and stacks with room become buttons. */
  onPick?: (place: Place) => void;
  /** Places already picked (shown highlighted). */
  picked?: Place[];
  /** Tapping a picked place in a pile un-picks it (row slots toggle through onPick). */
  onUnpick?: (place: Place) => void;
  /** When set, bottles become buttons (open the card, or swap while moving). */
  onBottleClick?: (bottle: PlacedBottle, place: Place) => void;
  /** The finger touched a bottle (before the tap ends): a head start for loading its card. */
  onBottlePress?: (bottleId: string) => void;
  /** The bottle being moved, drawn highlighted. */
  activeBottleId?: string;
  view?: FridgeViewMode;
  /** A cabinet or rack: a wooden frame instead of the dark fridge. */
  cabinet?: boolean;
  /** Visitors: draw only the bottles, no empty places or empty shelves. */
  hideEmpty?: boolean;
};

/**
 * Drawing of a fridge: one frame per shelf (top first), one line per zone.
 * Bottles are neutral; only the small year badge carries the drink-window
 * color (never red frames – red reads as "bad wine").
 */
export function FridgePreview({ shelves, onPick, picked = [], onUnpick, onBottleClick, onBottlePress, activeBottleId, view = "labels", hideEmpty = false, cabinet = false }: Props) {
  // The shelves are the biggest thing on the screen, and their wood photo is
  // found only once the CSS is read. Asking for it with the HTML shows the
  // fridge about a second sooner on a slow phone (Lighthouse, 30.11).
  preload("/textures/shelf-wood.webp", { as: "image", fetchPriority: "high" });
  const t = useT();
  // Visitors (friends, a view link) care about the bottles, not the free
  // places: only shelves and rows that hold something, packed together.
  const shown = shelves
    .map((shelf, i) => ({ shelf, no: i + 1 }))
    .filter(({ shelf }) => !hideEmpty || shelf.zones.some((z) => (z.bottles ?? []).length > 0));
  if (shown.length === 0) return <p className="text-center text-sm text-muted">{t.fridge.empty}</p>;
  return (
    // w-fit: the fridge is as wide as its widest shelf, not the whole page.
    <ol className={`mx-auto flex w-fit min-w-72 max-w-full touch-manipulation flex-col gap-2 ${cabinet ? "rounded-md bg-cabinet" : "rounded-2xl bg-fridge"} p-3 select-none [-webkit-touch-callout:none]`} aria-label={t.fridge.drawing}>
      {shown.map(({ shelf, no }) => (
        <li key={no} className="wood relative flex items-center gap-2 rounded-lg p-2">
          <span className="w-5 shrink-0 text-center text-xs text-on-fridge/80" aria-hidden="true">
            {no}
          </span>
          {/* A shelf narrower than the fridge sits in the middle; its rows keep their offsets as one block.
              dir="rtl" in every language: the drawing is the real fridge and slot 1 is the rightmost (as the
              AI is told too), so English must not mirror it. A row wider than the screen scrolls, all the
              shelf's rows together, starting at slot 1 (wrapping would break a pile or two rows apart).
              -m-1 p-1: a scroller clips what sticks out of it, up and down too, and the ring around a
              drop target or a chosen bottle (4px out) was cut (user's screenshot); same place, room for it. */}
          <div dir="rtl" className="-m-1 flex min-w-0 flex-1 justify-center-safe overflow-x-auto p-1">
            <div className="flex min-w-0 flex-col gap-1.5">
              {shelfDrawing(shelf.zones).map(({ shift, tail, layer, newPart }, j) => {
                const zone = shelf.zones[j];
                return hideEmpty && (zone.bottles ?? []).length === 0 ? null : (
                <ZoneLine
                  key={zone.id ?? j}
                  zone={zone}
                  alone={shelf.zones.length === 1}
                  hideEmpty={hideEmpty}
                  shift={hideEmpty ? 0 : shift}
                  tail={hideEmpty ? 0 : tail}
                  // A pile: each level is shifted into the grooves of the one below, and sits close above it.
                  layer={layer}
                  secondPile={newPart}
                  front={frontZone(shelf.zones) === zone}
                  shelfNo={no}
                  onPick={onPick}
                  onUnpick={onUnpick}
                  picked={picked}
                  onBottleClick={onBottleClick}
                  onBottlePress={onBottlePress}
                  activeBottleId={activeBottleId}
                  view={view}
                />
                );
              })}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Empty room beside a level of a pile (less the gap that follows it); it shrinks as the slots do. */
function HalfSlots({ count }: { count: number }) {
  if (count <= 0) return null;
  return <span aria-hidden="true" className="min-w-0" style={{ flex: `0 1 calc(var(--half) * ${count} - 0.25rem)` }} />;
}

type Cell = { bottle?: PlacedBottle; picked: boolean; place: Place | null; slot: number };

function ZoneLine({
  zone,
  alone = false,
  shift = 0,
  tail = 0,
  layer,
  secondPile = false,
  front = false,
  shelfNo,
  onPick,
  onUnpick,
  picked,
  onBottleClick,
  onBottlePress,
  activeBottleId,
  view,
  hideEmpty = false,
}: {
  zone: DrawnZone;
  /** The shelf's only zone: its name ("שורה") says nothing the picture doesn't, so it is not shown. */
  alone?: boolean;
  hideEmpty?: boolean;
  /** In half slots. */
  shift?: number;
  tail?: number;
  layer?: "upper" | "lower";
  /** The front pile's first level: a line sets it apart from what is behind it. */
  secondPile?: boolean;
  /** Bottles lying across the front of the shelf: set apart by a dashed line. */
  front?: boolean;
  shelfNo: number;
  onPick?: (p: Place) => void;
  onUnpick?: (p: Place) => void;
  picked: Place[];
  onBottleClick?: (bottle: PlacedBottle, place: Place) => void;
  /** The finger touched a bottle (before the tap ends): a head start for loading its card. */
  onBottlePress?: (bottleId: string) => void;
  activeBottleId?: string;
  view: FridgeViewMode;
}) {
  const t = useT();
  const locale = useLocale();
  const zoneName = alone ? "" : zoneLabel(zone.label ?? "", locale);
  // A pile layer never wraps (that would break the picture): its bottles shrink instead.
  const shape = layer ? `${SLOT_SHAPE[view]} min-w-0` : `${SLOT_SHAPE[view]} shrink-0`;
  const bottles = zone.bottles ?? [];
  const pickedHere = picked.filter((p) => p.zoneId === zone.id);
  const isStack = zone.kind === "stack";

  // A row has numbered places. A stack has none: its bottles fill it from
  // the start, then the places just picked, then empty room.
  const cells: Cell[] = Array.from({ length: Math.max(zone.capacity, isStack ? bottles.length : 0) }, (_, k) => {
    const slot = k + 1;
    const place = zone.id ? { zoneId: zone.id, slot: isStack ? null : slot } : null;
    if (isStack) return { bottle: bottles[k], picked: k >= bottles.length && k < bottles.length + pickedHere.length, place, slot };
    return { bottle: bottles.find((b) => b.slot === slot), picked: pickedHere.some((p) => p.slot === slot), place, slot };
  });
  const where = isStack
    ? `${zoneName || t.fridge.pile}, ${t.fridge.shelf(shelfNo)}`
    : [t.fridge.shelf(shelfNo), zoneName, t.fridge.place].filter(Boolean).join(", ");
  // Invisible room for the shelf-edge label, so it never covers a bottle.
  const spacer = zoneName ? <span className="invisible shrink-0 px-1 text-[10px]" aria-hidden="true">{zoneName}</span> : null;
  const layerClass =
    layer === "lower" ? "-mt-1" : front || secondPile ? "mt-0.5 border-t border-dashed border-on-fridge/30 pt-1.5" : "";

  return (
    <div
      className={`flex flex-nowrap items-center gap-1 ${HALF_STEP[view]} ${layerClass}`}
      style={shift && !layer ? { marginInlineStart: `calc(var(--half) * ${shift})` } : undefined}
      title={zoneName}
    >
      {/* The row is drawn right to left: in English the label's room comes first, on the right. */}
      {locale !== "he" && view === "dots" && spacer}
      {layer && <HalfSlots count={shift} />}
      {cells.map(({ bottle, picked: isPicked, place, slot }) => {
        if (!bottle && hideEmpty) return null;
        if (bottle) {
          return onBottleClick && place ? (
            <button
              key={slot}
              type="button"
              onClick={() => onBottleClick(bottle, place)}
              onPointerDown={() => onBottlePress?.(bottle.id)}
              // For drag to move (drag-to-move.tsx): which bottle, and the place it marks as a target.
              data-bottle={bottle.id}
              data-zone={place.zoneId}
              data-slot={place.slot ?? ""}
              className={`${shape} select-none [-webkit-touch-callout:none] ${bottle.id === activeBottleId ? "ring-2 ring-on-fridge ring-offset-2 ring-offset-shelf" : ""}`}
              aria-label={`${bottle.title} ${bottle.year ?? "NV"}, ${isStack ? where : `${where} ${slot}`}`}
            >
              <BottleSlot bottle={bottle} view={view} shape={`${shape} !w-full`} />
            </button>
          ) : (
            <BottleSlot key={slot} bottle={bottle} view={view} shape={shape} />
          );
        }
        // Un-picking: a row slot toggles through onPick; a pile place has no number, so it needs onUnpick.
        const action = !place ? undefined : isPicked ? (isStack ? onUnpick : onPick) : onPick;
        if (action && place) {
          return (
            <button
              key={slot}
              type="button"
              onClick={() => action(place)}
              data-zone={place.zoneId}
              data-slot={place.slot ?? ""}
              aria-pressed={isPicked}
              aria-label={isStack ? `${isPicked ? t.fridge.unpick : t.fridge.freePlace}, ${where}` : `${where} ${slot}`}
              className={`${shape} border-2 ${
                isPicked ? "border-on-fridge bg-on-fridge" : "border-on-fridge/35 bg-slot hover:border-on-fridge/80"
              }`}
            />
          );
        }
        return (
          <span
            key={slot}
            className={`${shape} border-2 ${isPicked ? "border-on-fridge bg-on-fridge" : "border-on-fridge/25 bg-slot"}`}
            aria-hidden="true"
          />
        );
      })}
      {layer && <HalfSlots count={tail} />}
      {/* In the labels view the slots fill the row; the back row is always drawn first. */}
      {/* At the shelf's own edge, across from the shelf number (user, 8 and 10 Dec): the left in Hebrew,
          the right in English. Absolute against the shelf, so a centered row does not carry it inward; it
          keeps its row's height. */}
      {zoneName && view === "dots" && (
        <>
          {locale === "he" && spacer}
          <span className={`absolute text-[10px] text-on-fridge/50 ${locale === "he" ? "left-2" : "right-2"}`}>{zoneName}</span>
        </>
      )}
    </div>
  );
}

/**
 * An occupied row slot with the colored year badge. In the labels view it
 * shows the label photo; without one, the wine's name.
 */
function BottleSlot({ bottle, view, shape = SLOT_SHAPE[view] }: { bottle: PlacedBottle; view: FridgeViewMode; shape?: string }) {
  const t = useT();
  // A thumbnail not made yet answers 404: show the name until it is (a new
  // photo is a new link, so it is tried again then).
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span
      className={`relative flex flex-col items-center justify-center gap-0.5 overflow-hidden bg-[#d9d2cb] ${shape}`}
      title={`${bottle.title} · ${bottle.year ?? "NV"} · ${t.drinkState[bottle.state]}`}
    >
      {view === "labels" && bottle.thumb && bottle.thumb !== failed ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- a 7KB thumbnail the phone caches; next/image adds nothing here */}
          <img src={bottle.thumb} onError={() => setFailed(bottle.thumb)} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full object-cover select-none [-webkit-user-drag:none]" />
          <span className="absolute bottom-0.5 end-0.5 shadow-sm">
            <YearBadge bottle={bottle} />
          </span>
        </>
      ) : view === "labels" ? (
        <>
          {/* No photo: the name in the middle, the year in the same corner as
              on a photo (decision 9א), with room left for it below the name. */}
          <WineLabel text={bottle.label} className="mb-3 w-full px-0.5" />
          <span className="absolute bottom-0.5 end-0.5">
            <YearBadge bottle={bottle} />
          </span>
        </>
      ) : (
        <YearBadge bottle={bottle} />
      )}
    </span>
  );
}

/**
 * Up to two lines of text, cut with "…" when too long. dir=auto: Hebrew or
 * Latin. Sized and cut by slotLabel: lines break between words only.
 */
function WineLabel({ text, className = "" }: { text: string; className?: string }) {
  const label = slotLabel(text);
  return (
    <span dir="auto" className={`line-clamp-2 text-center font-medium leading-tight text-black ${label.size} ${className}`}>
      {label.text}
    </span>
  );
}

function YearBadge({ bottle }: { bottle: PlacedBottle }) {
  return (
    <span
      className="rounded-sm px-0.5 text-[10px] font-bold leading-4 text-black tabular-nums ring-1 ring-black/20"
      style={{ backgroundColor: DRINK_STATES[bottle.state].color }}
    >
      {bottle.year ? String(bottle.year).slice(-2) : "NV"}
    </span>
  );
}
