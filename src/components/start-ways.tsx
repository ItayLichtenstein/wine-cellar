"use client";

import Link from "@/components/link";
import { LineIcon, type IconName } from "@/components/line-icon";
import { useT } from "@/i18n/provider";

/**
 * The ways to start, on the welcome page and on the home page of an empty
 * cellar: the same offers in both, so leaving the welcome page loses nothing.
 * `from`: added to the links, so the way back leads to the page they came from.
 */
export function StartWays({ from = "", ai = true }: { from?: string; ai?: boolean }) {
  const w = useT().guide.ways;
  const box = "flex items-center gap-3 rounded-xl border p-4 text-start";
  const inside = (icon: IconName, [name, text]: [string, string]) => (
    <>
      <LineIcon name={icon} className="size-7 shrink-0" />
      <span className="flex flex-col">
        <span className="font-medium">{name}</span>
        <span className="text-sm text-balance opacity-80">{text}</span>
      </span>
    </>
  );
  return (
    <div className="flex flex-col gap-3">
      {/* One bottle first: most new users left at "how many shelves" (Dec 2026). */}
      <Link href={`/bottles/first${from}`} className={`${box} border-accent bg-accent text-on-accent`}>
        {inside("glass", w.bottle)}
      </Link>
      <Link href={`/fridges/new${from}`} className={`${box} border-accent/40 bg-surface`}>
        {inside("fridge", w.fridge)}
      </Link>
      {ai && (
        <Link href={`/ai${from}`} className={`${box} border-accent/40 bg-surface`}>
          {inside("sparkle", w.ai)}
        </Link>
      )}
    </div>
  );
}
