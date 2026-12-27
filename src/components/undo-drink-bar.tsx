"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "@/i18n/provider";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/client";
import { refreshAfterChange } from "@/lib/own-change";

type Undo = {
  tastingId: string;
  status: Database["public"]["Enums"]["bottle_status"];
  zoneId: string | null;
  slot: number | null;
};

const EVENT = "drink-undo";
const SHOW_MS = 10_000;

/** Called by the drink form right after "Cheers!" is saved. */
export function offerDrinkUndo(undo: Undo) {
  window.dispatchEvent(new CustomEvent<Undo>(EVENT, { detail: undo }));
}

/**
 * A strip above the bottom navigation for 10 seconds after drinking, with
 * "Undo". It lives in the layout because the bottle sheet closes on save.
 * The database allows the undo for 10 minutes (undo_drink), and puts the
 * bottle back where it stood, or outside the fridge if that place was taken.
 */
export function UndoDrinkBar() {
  const t = useT().drink;
  const router = useRouter();
  const [undo, setUndo] = useState<Undo | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  useEffect(() => {
    const onOffer = (e: Event) => {
      setUndo((e as CustomEvent<Undo>).detail);
      setState("idle");
    };
    window.addEventListener(EVENT, onOffer);
    return () => window.removeEventListener(EVENT, onOffer);
  }, []);

  useEffect(() => {
    if (!undo || state === "busy") return;
    const timer = setTimeout(() => setUndo(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [undo, state]);

  if (!undo) return null;

  async function run(u: Undo) {
    setState("busy");
    const { error } = await createClient().rpc("undo_drink", {
      p_tasting_id: u.tastingId,
      p_status: u.status,
      p_zone_id: u.zoneId ?? undefined,
      p_slot: u.slot ?? undefined,
    });
    if (error) return setState("failed");
    setUndo(null);
    refreshAfterChange(router);
  }

  // Just above the bottom navigation (and its safe area), and under a bottle's card (z-50) and its
  // dimming (z-45): it covered the buttons of the next bottle opened.
  return (
    <div role="status" className="fixed inset-x-4 bottom-[calc(5rem+var(--nav-safe))] z-[44] mx-auto md:start-60 md:bottom-6 flex max-w-xl items-center justify-between gap-3 rounded-2xl bg-foreground px-4 py-3 text-sm text-background shadow-lg">
      <span>{state === "failed" ? t.undoFailed : t.drunkUndo}</span>
      {state !== "failed" && (
        <button type="button" onClick={() => run(undo)} disabled={state === "busy"} className="hit-44 shrink-0 rounded-full bg-background px-3 py-1 font-semibold text-foreground disabled:opacity-60">
          {t.undo}
        </button>
      )}
    </div>
  );
}
