import Link from "@/components/link";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** On a page that is empty until there are bottles: the way to add the first one. */
export async function FirstBottleLink() {
  const [user, supabase, t] = await Promise.all([getCurrentUser(), createClient(), getT()]);
  if (!user.canEdit) return null;
  const { count } = await supabase.from("fridges").select("id", { count: "exact", head: true }).eq("cellar_id", user.cellarId);
  // With a fridge, the full form, which also picks a place in it.
  return (
    <Link href={count ? "/bottles/new" : "/bottles/first"} className="self-start rounded-full bg-accent px-4 py-2 text-sm font-medium text-on-accent">
      {t.home.firstBottle}
    </Link>
  );
}
