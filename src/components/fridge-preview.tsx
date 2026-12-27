"use client";

import { useState } from "react";
import { preload } from "react-dom";
import type { Zone } from "@/lib/fridge-layout";
import { levelOffsets, shelfParts } from "@/lib/shelf-levels";
import { slotLabel } from "@/lib/slot-label";
import { DRINK_STATES } from "@/lib/drink-state";
import type { PlacedBottle } from "@/lib/fridges";
import { useLocale, useT } from "@/i18n/provider";
import { zoneLabel } from "@/lib/zone-label";

/** A zone as drawn: from the setup form (no id/bottles) or from the database. */
type DrawnZone = Zone & { id?: string; bottles?: PlacedBottle[] };

/** A place in the fridge: a zone (a row, or one level of a pile) and the place in it, 1 = rightmost. */
export type Place = { zoneId: string; slot: number };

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

type ZoneDrawing = { shift: number; /** Empty room after the line, in half slots. Only on a shelf with a pile: its lines are equally wide, so on a narrow phone they shrink together. */ tail?: number; layer?: "upper" | "lower"; /** 0 = the part at the back; a dashed line sets each part apart from the one behind it. */ part: number };

/** How each zone of a shelf is drawn: its shift in half slots (a part narrower than the shelf's widest one sits in the middle), and its place in a pile. */
export function shelfDrawing(zones: { kind: string; capacity: number; label?: string }[]): ZoneDrawing[] {
  const parts = shelfParts(zones).map((part) => {
    const pile = zones[part[0]].kind !== "row";
    const capacities = part.map((i) => zones[i].capacity);
    const offsets = pile ? levelOffsets(capacities) : [0];
    return { pile, capacities, offsets, width: Math.max(...capacities.map((c, i) => offsets[i] + 2 * c)) };
  });
  const width = Math.max(0, ...parts.map((p) => p.width));
  const hasPile = parts.some((p) => p.pile);
  return parts.flatMap((p, part) =>
    p.capacities.map((capacity, i): ZoneDrawing => {
      const shift = p.offsets[i] + (width - p.width) / 2;
      return {
        shift,
        part,
        ...(hasPile && { tail: width - shift - 2 * capacity }),
        // "lower" = any level resting under another one.
        ...(p.pile && { layer: i === 0 ? ("upper" as const) : ("lower" as const) }),
      };
    }),
  );
}

// Slot size per view. On a phone labels are 3rem wide so 5 slots still fit
// a row; from the sm breakpoint (640px) there is room for bigger slots.
const SLOT_SHAPE: Record<FridgeViewMode, string> = {
  labels: "h-[min(3.5rem,56px)] w-[min(3rem,48px)] sm:h-[min(5rem,80px)] sm:w-[min(4rem,64px)] rounded-[0.5rem]", // portrait, like a label; corners kept as before the rounder theme
  dots: "size-9 sm:size-11 rounded-full",
};
// On the narrowest phones (320px) five labels are a little wider than the shelf: they shrink to fit.
const NARROW = "max-[359px]:min-w-[min(2.6rem,42px)] max-[359px]:shrink";

// The phone's sizes on every screen, for a drawing inside a narrow box:
// the sizes above grow with the screen, not with the box around the fridge.
const phoneOnly = (classes: string) => classes.split(" ").filter((c) => !c.startsWith("sm:")).join(" ");

type Props = {
  shelves: { zones: DrawnZone[] }[];
  /** When set, empty places become buttons. */
  onPick?: (place: Place) => void;
  /** Places already picked (shown highlighted). */
  picked?: Place[];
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
  /** Stays as small as on a phone, also on a computer (the picture on the sign-in page). */
  small?: boolean;
};

/**
 * Drawing of a fridge: one frame per shelf (top first), one line per zone.
 * Bottles are neutral; only the small year badge carries the drink-window
 * color (never red frames – red reads as "bad wine").
 */
export function FridgePreview({ shelves, onPick, picked = [], onBottleClick, onBottlePress, activeBottleId, view = "labels", hideEmpty = false, cabinet = false, small = false }: Props) {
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
    <ol className={`mx-auto flex w-fit min-w-[min(18rem,100%)] max-w-full touch-manipulation flex-col gap-2 ${cabinet ? "rounded-md bg-cabinet" : "rounded-2xl bg-fridge"} p-3 select-none [-webkit-touch-callout:none]`} aria-label={t.fridge.drawing}>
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
              {shelfDrawing(shelf.zones)
                .map((drawing, j) => ({ ...drawing, zone: shelf.zones[j], j }))
                // Before the lines are placed: a hidden level must not take its part's line with it.
                .filter(({ zone }) => !hideEmpty || (zone.bottles ?? []).length > 0)
                .map(({ shift, tail, layer, part, zone, j }, i, drawn) => (
                <ZoneLine
                  key={zone.id ?? j}
                  zone={zone}
                  alone={shelf.zones.length === 1}
                  hideEmpty={hideEmpty}
                  shift={hideEmpty ? 0 : shift}
                  tail={hideEmpty && tail !== undefined ? 0 : tail}
                  // A pile: each level is shifted into the grooves of the one below, and sits close above it.
                  layer={layer}
                  line={i > 0 && drawn[i - 1].part !== part}
                  shelfNo={no}
                  onPick={onPick}
                  picked={picked}
                  onBottleClick={onBottleClick}
                  onBottlePress={onBottlePress}
                  activeBottleId={activeBottleId}
                  view={view}
                  small={small}
                />
              ))}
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
  tail,
  layer,
  line = false,
  shelfNo,
  onPick,
  picked,
  onBottleClick,
  onBottlePress,
  activeBottleId,
  view,
  hideEmpty = false,
  small = false,
}: {
  zone: DrawnZone;
  /** The shelf's only zone: its name ("שורה") says nothing the picture doesn't, so it is not shown. */
  alone?: boolean;
  hideEmpty?: boolean;
  small?: boolean;
  /** In half slots. */
  shift?: number;
  /** Set on a shelf with a pile: the line shrinks with the others on a narrow phone. */
  tail?: number;
  layer?: "upper" | "lower";
  /** The first line of the shelf's next part (the front row or pile): a dashed line sets it apart from what is behind it. */
  line?: boolean;
  shelfNo: number;
  onPick?: (p: Place) => void;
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
  // On a shelf with a pile the bottles shrink instead of scrolling, all lines alike.
  const shrinks = tail !== undefined;
  const size = small ? phoneOnly(SLOT_SHAPE[view]) : SLOT_SHAPE[view];
  const half = small ? phoneOnly(HALF_STEP[view]) : HALF_STEP[view];
  const shape = shrinks || small ? `${size} min-w-0` : `${size} shrink-0 ${view === "labels" ? NARROW : ""}`;
  const bottles = zone.bottles ?? [];
  const pickedHere = picked.filter((p) => p.zoneId === zone.id);

  const cells: Cell[] = Array.from({ length: zone.capacity }, (_, k) => {
    const slot = k + 1;
    const place = zone.id ? { zoneId: zone.id, slot } : null;
    return { bottle: bottles.find((b) => b.slot === slot), picked: pickedHere.some((p) => p.slot === slot), place, slot };
  });
  const where = [t.fridge.shelf(shelfNo), zoneName, t.fridge.place].filter(Boolean).join(", ");
  // Invisible room for the shelf-edge label, so it never covers a bottle.
  const spacer = zoneName ? <span className="invisible shrink-0 px-1 text-[10px]" aria-hidden="true">{zoneName}</span> : null;
  const layerClass =
    line ? "mt-0.5 border-t border-dashed border-on-fridge/30 pt-1.5" : layer === "lower" ? "-mt-1" : "";

  return (
    <div
      className={`flex flex-nowrap items-center gap-1 ${half} ${layerClass}`}
      // Padding, not margin: the dashed line above stays as wide as the shelf.
      style={shift && !shrinks ? { paddingInlineStart: `calc(var(--half) * ${shift})` } : undefined}
      title={zoneName}
    >
      {/* The row is drawn right to left: in English the label's room comes first, on the right. */}
      {locale !== "he" && view === "dots" && spacer}
      {shrinks && <HalfSlots count={shift} />}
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
              data-slot={place.slot}
              className={`${shape} select-none [-webkit-touch-callout:none] ${bottle.id === activeBottleId ? "ring-2 ring-on-fridge ring-offset-2 ring-offset-shelf" : ""}`}
              aria-label={`${bottle.title} ${bottle.year ?? "NV"}, ${where} ${slot}`}
            >
              <BottleSlot bottle={bottle} view={view} shape={`${shape} !w-full`} />
            </button>
          ) : (
            <BottleSlot key={slot} bottle={bottle} view={view} shape={shape} />
          );
        }
        if (onPick && place) {
          return (
            <button
              key={slot}
              type="button"
              onClick={() => onPick(place)}
              data-zone={place.zoneId}
              data-slot={place.slot}
              aria-pressed={isPicked}
              aria-label={`${where} ${slot}`}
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
      {shrinks && <HalfSlots count={tail} />}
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
 * An occupied place with the colored year badge. In the labels view it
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
