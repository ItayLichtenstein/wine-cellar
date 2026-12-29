"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useT } from "@/i18n/provider";
import { addressToCopy, isInAppBrowser } from "@/lib/in-app-browser";
import { isInstalled } from "@/lib/platform";

const SEEN = "in-app-browser";
const noSubscribe = () => () => {};
// Remembered for this tab: back from Google, the page no longer knows it came from X.
const read = () => stored(SEEN) === "1" || isInAppBrowser(navigator.userAgent, document.referrer, isInstalled());

/** The link to paste in the phone's own browser, only for whoever came through a link inside another app. */
export function CopyLink() {
  const t = useT();
  const show = useSyncExternalStore(noSubscribe, read, () => false);
  const [copied, setCopied] = useState(false);
  // Copying refused: the address itself, to select by hand.
  const [address, setAddress] = useState<string | null>(null);
  useEffect(() => {
    try {
      if (show) sessionStorage.setItem(SEEN, "1");
    } catch {
      // storage blocked: recognised again on each page view
    }
  }, [show]);
  if (!show) return null;

  async function copy() {
    const link = addressToCopy(window.location.href, stored);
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
    <div className="flex w-full flex-col items-center gap-2 text-sm">
      <p className="text-muted">
        <span className="inline-block">{t.login.cantSignIn}</span>{" "}
        <span className="inline-block">{t.login.tryBrowser}</span>
      </p>
      <button type="button" onClick={copy} className="min-h-11 min-w-32 rounded-full border border-muted/40 px-4 py-2 font-medium">
        {copied ? t.login.linkCopied : t.login.copyLink}
      </button>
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
