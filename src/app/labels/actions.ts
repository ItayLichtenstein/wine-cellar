"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { LABEL_BUCKET } from "@/lib/label-image";
import { createClient } from "@/lib/supabase/server";

// A label photo an AI suggested (migration 58): the user approves or rejects
// it. Public endpoints like every Server Action: the id is checked here, and
// the writes run as the signed-in user, so RLS decides whose cellar they touch.

const Id = z.uuid();
type Result = { ok: true } | { ok: false };

async function signedIn() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub ? supabase : null;
}

/** The photo becomes the wine's label, with its fridge thumbnail. */
export async function approveSuggestion(id: string): Promise<Result> {
  const parsed = Id.safeParse(id);
  const supabase = await signedIn();
  if (!parsed.success || !supabase) return { ok: false };
  const { error } = await supabase.rpc("approve_label_suggestion", { p_id: parsed.data });
  if (error) return { ok: false };
  // Not /labels: the answer stays on screen until the user leaves the page.
  revalidatePath("/");
  return { ok: true };
}

/** The photo is deleted; its link is kept so the AI does not suggest it again. */
export async function rejectSuggestion(id: string): Promise<Result> {
  const parsed = Id.safeParse(id);
  const supabase = await signedIn();
  if (!parsed.success || !supabase) return { ok: false };
  const { data: s } = await supabase.from("label_suggestions").select("path").eq("id", parsed.data).eq("status", "pending").maybeSingle();
  if (!s) return { ok: false };
  const { error } = await supabase.from("label_suggestions").update({ status: "rejected", path: null, thumb: null }).eq("id", parsed.data).eq("status", "pending");
  if (error) return { ok: false };
  // The file goes too (storage RLS: an editor of the same cellar).
  if (s.path) await supabase.storage.from(LABEL_BUCKET).remove([s.path]);
  return { ok: true };
}
