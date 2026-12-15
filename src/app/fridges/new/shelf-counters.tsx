"use client";

import { useLocale, useT } from "@/i18n/provider";
import { LIMITS, frontZone, withoutFront } from "@/lib/fridge-layout";
import { hasLevels, maxLevels, shelfParts, type LevelZone } from "@/lib/shelf-levels";
import { zoneLabel } from "@/lib/zone-label";
import { Stepper } from "./stepper";

type Props = {
  zones: LevelZone[];
  shelfNo: number;
  onLevels: (part: number, levels: number) => void;
  onCapacity: (zone: number, capacity: number) => void;
};

/**
 * A shelf's counters: for each part (back, front) how many levels of bottles
 * lie on each other, and how many bottles each level holds – any number, as
 * real piles are not always pyramids.
 */
export function ShelfCounters({ zones, shelfNo, onLevels, onCapacity }: Props) {
  const f = useT().fridgeSetup;
  const locale = useLocale();
  const front = frontZone(zones);
  const name = (z: number) => zoneLabel(zones[z].label, locale);
  const capacity = (z: number, text: string) => (
    <Line key={z} text={text}>
      <Stepper
        value={zones[z].capacity}
        onChange={(v) => onCapacity(z, v)}
        min={zones[z] === front ? 0 : LIMITS.capacity.min}
        max={LIMITS.capacity.max}
        label={f.zoneOnShelf(name(z), shelfNo)}
      />
    </Line>
  );
  if (!hasLevels(zones)) return <div className="flex flex-col gap-2">{zones.map((_, z) => capacity(z, name(z)))}</div>;

  const parts = shelfParts(withoutFront(zones));
  return (
    <div className="flex flex-col gap-3">
      {parts.map((part, p) => {
        const title = parts.length === 1 ? f.parts.only : p === 0 ? f.parts.back : f.parts.front;
        const levelName = (i: number) => (i === part.length - 1 ? f.level.bottom : i === 0 ? f.level.top : f.level.middle);
        return (
          <div key={p} role="group" aria-label={f.zoneOnShelf(title, shelfNo)} className="flex flex-col gap-2 border-t border-muted/20 pt-2">
            {parts.length > 1 && <span className="text-sm font-medium">{title}</span>}
            <Line text={f.levels}>
              <Stepper
                value={part.length}
                onChange={(n) => onLevels(p, n)}
                min={1}
                max={maxLevels(zones, p)}
                label={`${f.levels}, ${f.zoneOnShelf(title, shelfNo)}`}
              />
            </Line>
            {part.map((z, i) => capacity(z, part.length === 1 ? f.inRow : levelName(i)))}
          </div>
        );
      })}
      {front && <div className="border-t border-muted/20 pt-2">{capacity(zones.length - 1, name(zones.length - 1))}</div>}
    </div>
  );
}

function Line({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-muted">{text}</span>
      {children}
    </div>
  );
}
