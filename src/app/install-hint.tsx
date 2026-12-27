"use client";

import Link from "@/components/link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { CloseButton } from "@/components/close-button";
import { LineIcon } from "@/components/line-icon";
import { useT } from "@/i18n/provider";
import { detectPlatform, isInstalled } from "@/lib/platform";

/**
 * After the first bottle, once: the cellar can live on the home screen.
 * It shows for one visit in which it was really on the screen (it stands
 * below the fridge), and never again (testers disliked cards that keep coming
 * back); "More" keeps the way there. Phones only, and not in the installed
 * app itself.
 */
const SEEN = "install-hint-seen"; // localStorage: it had its visit
const VISIT = "install-hint-visit"; // sessionStorage: this is that visit
const EVENT = "install-hint-change";

function read(): boolean {
  try {
    if (isInstalled() || detectPlatform() === "other") return false;
    return sessionStorage.getItem(VISIT) === "1" || localStorage.getItem(SEEN) !== "1";
  } catch {
    return false; // Storage blocked: it could not remember that it was closed.
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

export function InstallHint() {
  const t = useT();
  const card = useRef<HTMLElement>(null);
  const show = useSyncExternalStore(subscribe, read, () => false);

  useEffect(() => {
    if (!show || !card.current) return;
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      localStorage.setItem(SEEN, "1");
      sessionStorage.setItem(VISIT, "1");
      watcher.disconnect();
    }, { threshold: 0.9 });
    watcher.observe(card.current);
    return () => watcher.disconnect();
  }, [show]);

  function close() {
    localStorage.setItem(SEEN, "1");
    sessionStorage.removeItem(VISIT);
    window.dispatchEvent(new Event(EVENT));
  }

  if (!show) return null;
  return (
    <section ref={card} aria-label={t.installHint} className="flex items-center gap-3 rounded-xl bg-surface p-3 ps-4">
      <span className="text-accent">
        <LineIcon name="phone" className="size-6" />
      </span>
      <Link href="/install" className="flex-1 text-balance font-medium">
        {t.installHint}
      </Link>
      <CloseButton onClick={close} label={t.common.close} />
    </section>
  );
}
