import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { currencySymbol, type CurrencySymbol } from "@/lib/currency";
import type { FirstStepsState } from "@/lib/first-steps";

export type CurrentUser = {
  id: string;
  /**
   * The user's own cellar. Every query of "my" data filters by it: once
   * friends exist, RLS lets a user read friends' cellars too (ADR 0008).
   */
  cellarId: string;
  /** The sign of the cellar's prices: ₪ unless another currency was chosen on the English address. */
  currency: CurrencySymbol;
  displayName: string;
  /** False until the user confirmed a name (first sign-in). */
  onboarded: boolean;
  /** The first-steps card: never shown, shown once, in use, or closed. */
  firstSteps: FirstStepsState;
  /** Partners all edit (no viewer level since 26 Nov 2026); false only for a legacy viewer row. RLS enforces it anyway. */
  canEdit: boolean;
};

/**
 * The signed-in user, or a redirect to /login.
 * One place for this check = the "Data Access Layer" pattern from the
 * Next.js docs. Must be called inside a <Suspense> boundary, because it
 * reads the request's cookies. `cache` = one lookup per request, however
 * many components ask.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();

  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  // Both at once: one round trip to the database instead of two.
  // RLS lets a user read their own profile only (and their household's).
  const [{ data: profile }, { data: member }] = await Promise.all([
    supabase.from("profiles").select("display_name, onboarded_at, first_steps").eq("id", userId).single(),
    supabase.from("cellar_members").select("cellar_id, role, cellars(currency)").eq("user_id", userId).maybeSingle(),
  ]);
  // Every user gets a cellar on sign-up (trigger), so this only fails mid-reset.
  if (!member) redirect("/login");

  return {
    id: userId,
    cellarId: member.cellar_id,
    currency: currencySymbol(member.cellars?.currency),
    displayName: profile?.display_name ?? "",
    onboarded: Boolean(profile?.onboarded_at),
    firstSteps: (profile?.first_steps ?? null) as FirstStepsState,
    canEdit: member.role === "member",
  };
});
