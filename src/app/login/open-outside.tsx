"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useT } from "@/i18n/provider";
import { isInAppBrowser, outsideLink } from "@/lib/in-app-browser";
import { isInstalled } from "@/lib/platform";

const noSubscribe = () => () => {};
const read = () => isInAppBrowser(navigator.userAgent, document.referrer, isInstalled());

/** "Open in browser", only for whoever came through a link inside another app. */
export function OpenOutside() {
  const t = useT();
  const show = useSyncExternalStore(noSubscribe, read, () => false);
  // Some apps ignore the address: we are still here a moment later, so offer to copy the link.
  const [stayed, setStayed] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!show) return null;

  function open() {
    const link = outsideLink(window.location.href, navigator.userAgent);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => document.visibilityState === "visible" && setStayed(true), 1500);
    if (link) window.location.href = link;
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="-mt-4 flex flex-col items-center gap-1 text-sm">
      <button type="button" onClick={stayed ? copy : open} className="min-h-11 px-3 text-muted underline underline-offset-4">
        {stayed ? t.login.copyLink : t.login.openOutside}
      </button>
      <p role="status" className="text-muted">
        {copied && t.login.linkCopied}
      </p>
    </div>
  );
}
