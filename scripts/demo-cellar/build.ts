/**
 * Builds the demo cellar ("המרתף של דנה" / "Dana's cellar") in the LOCAL
 * Supabase, for screenshots (README, posts). Fictional user, real label
 * photos from Wikimedia Commons (see CREDITS.md next to this file).
 *
 *   node --experimental-strip-types scripts/demo-cellar/build.ts        # Hebrew
 *   node --experimental-strip-types scripts/demo-cellar/build.ts --en   # English
 *
 * Then sign in at http://localhost:3000/dev-login?as=demo
 *
 * - Local only: refuses any Supabase URL that is not on this computer.
 * - Signs in as demo@example.com (signs it up on the first run), so RLS
 *   applies as for any user.
 * - Safe to run again: empties the demo cellar first, then builds it anew.
 * - Drinking windows are relative to the current year, so the colours and
 *   the "what to drink now" strip look the same whenever it runs.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { stripJpegMetadata } from "../../src/lib/jpeg-metadata.ts";
import { readEnv } from "../import-target.ts";
import { WINES, SHELVES } from "../../src/lib/demo-wines.ts";

const EMAIL = "demo@example.com";
const PASSWORD = "local-dev-password";
const english = process.argv.includes("--en");
const y = new Date().getFullYear();

async function main() {
  const env = readEnv(".env.local");
  const url = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw new Error("Local Supabase only");
  const supabase = createClient(url, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

  // Sign in, or sign up on the first run (local sign-ups need no email confirmation).
  const signIn = await supabase.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });
  let userId = signIn.data.user?.id;
  if (!userId) {
    const signUp = await supabase.auth.signUp({ email: EMAIL, password: PASSWORD });
    if (signUp.error || !signUp.data.session) throw new Error(`Sign-up failed: ${signUp.error?.message ?? "no session"}`);
    userId = signUp.data.session.user.id;
  }
  const { data: cellarId } = await supabase.rpc("my_cellar_id");
  if (!cellarId) throw new Error("No cellar");

  // Empty the cellar (wines cascade to vintages and bottles, fridges to shelves) and its photos.
  await supabase.from("wines").delete().eq("cellar_id", cellarId);
  await supabase.from("fridges").delete().eq("cellar_id", cellarId);
  const { data: old } = await supabase.storage.from("labels").list(cellarId, { limit: 1000 });
  if (old?.length) await supabase.storage.from("labels").remove(old.map((f) => `${cellarId}/${f.name}`));

  await supabase
    .from("profiles")
    .update({
      display_name: english ? "Dana" : "דנה",
      locale: english ? "en" : "he",
      theme: "system", // the screenshot picks light or dark
      onboarded_at: new Date().toISOString(),
      first_steps: "closed",
    })
    .eq("id", userId);

  const fridgeName = english ? "Kitchen fridge" : "המקרר במטבח";
  const shelves = Array.from({ length: SHELVES }, () => ({ zones: [{ kind: "row", capacity: 5 }] }));
  const { data: fridgeId, error: fridgeError } = await supabase.rpc("create_fridge", { p_name: fridgeName, p_shelves: shelves });
  if (fridgeError) throw new Error(`Fridge: ${fridgeError.message}`);
  const { data: zones } = await supabase
    .from("shelf_zones")
    .select("id, shelves!inner(position, fridge_id)")
    .eq("shelves.fridge_id", fridgeId);
  const zoneOfShelf = new Map((zones ?? []).map((z) => [(z.shelves as unknown as { position: number }).position, z.id]));

  let added = 0;
  for (const w of WINES) {
    const { error: addError } = await supabase.rpc("add_bottles", {
      p_winery: w.winery,
      p_name: w.name,
      p_quantity: 1,
      p_type: w.type,
      p_year: w.year,
      p_places: [{ zone_id: zoneOfShelf.get(w.shelf), slot: w.slot }],
      p_drink_from: w.from === null ? null : y + w.from,
      p_drink_to: w.to === null ? null : y + w.to,
    });
    if (addError) throw new Error(`${w.winery} ${w.name}: ${addError.message}`);

    const { data: wine } = await supabase
      .from("wines")
      .select("id")
      .eq("cellar_id", cellarId)
      .eq("winery", w.winery)
      .eq("name", w.name)
      .single();
    if (!wine) throw new Error(`${w.winery} ${w.name}: not found after adding`);
    await supabase.from("wines").update({ country: w.country, region: w.region, grape: w.grape }).eq("id", wine.id);

    const jpeg = stripJpegMetadata(readFileSync(new URL(`./labels/${w.photo}.jpg`, import.meta.url)));
    const path = `${cellarId}/${wine.id}-${Date.now()}.jpg`;
    const { error: upError } = await supabase.storage.from("labels").upload(path, jpeg, { contentType: "image/jpeg" });
    if (upError) throw new Error(`${w.photo}: ${upError.message}`);
    await supabase.from("wines").update({ label_image_path: path }).eq("id", wine.id);
    added++;
  }
  console.log(`Demo cellar ready (${english ? "en" : "he"}): ${added} bottles in "${fridgeName}". Sign in at /dev-login?as=demo`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : "Build failed");
  process.exit(1);
});
