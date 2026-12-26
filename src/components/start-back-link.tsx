"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useT } from "@/i18n/provider";
import { BackLink } from "./back-link";

/**
 * The way up from a page that "Welcome to the cellar" leads to. Whoever came
 * from there (?from=start) goes back there, to pick another way to start;
 * whoever came from the home page (?from=home) goes back to it; everyone else
 * goes to the page's own parent, which is the fridge unless `up` says another.
 */
export function StartBackLink({ up }: { up?: { href: string; label: string } }) {
  const t = useT();
  const home = <BackLink href="/" label={t.nav.fridge} />;
  const parent = up ? <BackLink {...up} /> : home;
  return (
    <Suspense fallback={parent}>
      <Up home={home} parent={parent} label={t.demo.back} />
    </Suspense>
  );
}

function Up({ home, parent, label }: { home: React.ReactNode; parent: React.ReactNode; label: string }) {
  const from = useSearchParams().get("from");
  if (from === "start") return <BackLink href="/guide?first=1" label={label} />;
  return from === "home" ? home : parent;
}
