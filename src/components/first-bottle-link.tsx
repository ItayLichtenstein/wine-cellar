import Link from "@/components/link";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** On a page that is empty until there are bottles: the fridge first, and the first bottle. */
export async function FirstBottleLink() {
  const [user, supabase, t] = await Promise.all([getCurrentUser(), createClient(), getT()]);
  if (!user.canEdit) return null;
  const { count } = await supabase.from("fridges").select("id", { count: "exact", head: true }).eq("cellar_id", user.cellarId);
  const button = "rounded-full px-4 py-2 text-sm font-medium";
  const main = `${button} bg-accent text-on-accent`;
  // With a fridge, the full form, which also picks a place in it.
  if (count) return <Link href="/bottles/new" className={`self-start ${main}`}>{t.home.firstBottle}</Link>;
  return (
    <div className="flex flex-wrap gap-2">
      <Link href="/fridges/new" className={main}>{t.guide.setupFridge}</Link>
      <Link href="/bottles/first" className={`${button} border border-muted/40`}>{t.home.firstBottle}</Link>
    </div>
  );
}
