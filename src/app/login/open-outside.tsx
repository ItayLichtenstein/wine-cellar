"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useT } from "@/i18n/provider";
import { addressToOpen, isInAppBrowser, outsideLink } from "@/lib/in-app-browser";
import { isInstalled } from "@/lib/platform";

const SEEN = "in-app-browser";
const noSubscribe = () => () => {};
// Remembered for this tab: back from Google, the page no longer knows it came from X.
const read = () => stored(SEEN) === "1" || isInAppBrowser(navigator.userAgent, document.referrer, isInstalled());

const linkClass = "min-h-11 px-3 text-muted underline underline-offset-4";

/** "Open in browser", only for whoever came through a link inside another app. */
export function OpenOutside() {
  const t = useT();
  const show = useSyncExternalStore(noSubscribe, read, () => false);
  // Some apps ignore the address: we are still here a moment later, so offer to copy the link too.
  const [stayed, setStayed] = useState(false);
  const [copied, setCopied] = useState(false);
  // Copying refused: the address itself, to select by hand.
  const [address, setAddress] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    try {
      if (show) sessionStorage.setItem(SEEN, "1");
    } catch {
      // storage blocked: recognised again on each page view
    }
  }, [show]);
  if (!show) return null;

  function open() {
    const link = outsideLink(addressToOpen(window.location.href, stored), navigator.userAgent);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => document.visibilityState === "visible" && setStayed(true), 1500);
    if (link) window.location.href = link;
  }

  async function copy() {
    const link = addressToOpen(window.location.href, stored);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setAddress(null);
    } catch {
      setCopied(false);
      setAddress(link);
    }
  }

  return (
    <div className="-mt-4 flex w-full flex-col items-center text-sm">
      <button type="button" onClick={open} className={linkClass}>
        {t.login.openOutside}
      </button>
      {stayed && (
        <button type="button" onClick={copy} className={linkClass}>
          {t.login.copyLink}
        </button>
      )}
      <p role="status" className="text-muted">
        {copied && t.login.linkCopied}
      </p>
      {address && (
        <p dir="ltr" className="max-w-full select-all break-all rounded-lg bg-surface px-3 py-2">
          {address}
        </p>
      )}
    </div>
  );
}

function stored(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
