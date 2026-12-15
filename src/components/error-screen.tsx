"use client";

import { useEffect } from "react";
import { reportError } from "@/components/error-reporter";
import { useT } from "@/i18n/provider";
import { isNetworkError, nextRetry, type Retries } from "@/lib/network-error";

const KEY = "network-retries"; // for this tab, also across a reload

/** The wait before the next retry, and how to count it once it is made; null = it has tried enough. */
function plan(): { wait: number; count: () => void } | null {
  try {
    const { wait, after } = nextRetry(JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Retries | null, Date.now());
    return wait === null ? null : { wait, count: () => sessionStorage.setItem(KEY, JSON.stringify({ ...after, last: Date.now() })) };
  } catch {
    return null; // no storage: never risk an endless loop
  }
}

/**
 * The screen of both error boundaries (error.tsx, and global-error.tsx around it).
 * Shown when a page fails to load (e.g. the database is unreachable).
 * Never shows the technical error to the user – details stay in the
 * server log (security rule: error messages reveal nothing internal).
 * retry() re-fetches the page's data and renders it again. After a dropped
 * connection it runs by itself, and again when the network or the app is back.
 */
export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  const o = useT().oops;
  useEffect(() => {
    // The owner hears of it (ADR 0019); the user still sees no details.
    if (!isNetworkError(error)) return reportError("boundary", error);
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Offline, a retry cannot work: wait for the network to be back.
    const back = () => {
      if (document.visibilityState === "visible" && navigator.onLine) retry();
    };
    // One try after another while this screen is up; once the page is back it is gone, and so is the timer.
    const tryAgain = () => {
      const next = plan();
      // A drop that mends itself is no crash: it is reported only here.
      if (!next) return reportError("boundary", error);
      timer = setTimeout(() => {
        next.count();
        back();
        tryAgain();
      }, next.wait);
    };
    tryAgain();
    addEventListener("online", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(timer);
      removeEventListener("online", back);
      document.removeEventListener("visibilitychange", back);
    };
  }, [error, retry]);
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <div className="text-5xl" aria-hidden="true">🍷</div>
      <h1 className="text-2xl font-bold">{o.errorTitle}</h1>
      <p className="text-muted">
{o.errorLines.map((line, i) => (
          <span key={line}>
            {i > 0 && " "}
            <span className="inline-block">{line}</span>
          </span>
        ))}
      </p>
      <button type="button" onClick={retry} className="rounded-full bg-accent px-5 py-3 font-medium text-on-accent">
        {o.retry}
      </button>
    </main>
  );
}
