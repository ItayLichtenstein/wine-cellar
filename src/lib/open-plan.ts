import type { DrinkState } from "./drink-state";

/**
 * "When would you like to open it?" on the first-bottle form, as a drinking
 * window. The user's own plan, not an expert's: it stays editable on the
 * bottle's card. "Soon" reaches into next year, or a bottle added in
 * December would be past its window in January.
 */
export const OPEN_PLANS = ["soon", "years", "long", "unsure"] as const;
export type OpenPlan = (typeof OPEN_PLANS)[number];

export function planWindow(plan: OpenPlan, year: number): { from?: number; to?: number } {
  if (plan === "soon") return { from: year, to: year + 1 };
  if (plan === "years") return { from: year + 1, to: year + 4 };
  if (plan === "long") return { from: year + 5 };
  return {};
}

/** The one year worth saying about a bottle: when to start opening it, or until when. Null: say its state instead. */
export function openYear(b: { state: DrinkState; drinkFrom?: number | null; drinkTo?: number | null }): { from: number } | { until: number } | null {
  if ((b.state === "young" || b.state === "near") && b.drinkFrom) return { from: b.drinkFrom };
  if ((b.state === "now" || b.state === "soon" || b.state === "hold") && b.drinkTo) return { until: b.drinkTo };
  return null;
}
