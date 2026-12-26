"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useT } from "@/i18n/provider";
import { BackLink } from "./back-link";

/**
 * The way up from a page that "Welcome to the cellar" leads to. Whoever came
 * from there (?from=start) goes back there, to pick another way to start;
 * everyone else goes to the fridge.
 */
export function StartBackLink() {
  const t = useT();
  const home = <BackLink href="/" label={t.nav.fridge} />;
  return (
    <Suspense fallback={home}>
      <FromStart home={home} label={t.demo.back} />
    </Suspense>
  );
}

function FromStart({ home, label }: { home: React.ReactNode; label: string }) {
  return useSearchParams().get("from") === "start" ? <BackLink href="/guide?first=1" label={label} /> : home;
}
