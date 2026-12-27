"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useT } from "@/i18n/provider";
import { quotedParts } from "@/lib/meaning-units";
import { detectPlatform, isInstalled, type Platform } from "@/lib/platform";

// Chrome on Android fires this when the site can be installed; prompt() opens its own install dialog.
type InstallPrompt = Event & { prompt: () => Promise<void> };

const noop = () => () => {};

/**
 * The steps for the visitor's own phone, and a button for the other one, in
 * case the phone was read wrong or belongs to someone else. On a computer,
 * both. Read on the client only (the server can't know the phone), so the
 * first render shows both and server and client HTML match.
 */
export function InstallSteps() {
  const t = useT();
  const platform = useSyncExternalStore<Platform>(noop, detectPlatform, () => "other");
  const installed = useSyncExternalStore(
    noop,
    isInstalled,
    () => false,
  );
  const [showOther, setShowOther] = useState(false);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (installed) {
    return <p className="rounded-xl bg-surface p-4 shadow-sm">{t.install.already}</p>;
  }

  const ios = <Steps key="ios" title={t.install.iphone} steps={t.install.iosSteps} mine={platform === "ios"} />;
  const android = (
    <Steps key="android" title={t.install.android} steps={t.install.androidSteps} mine={platform === "android"}>
      {prompt && (
        <button
          type="button"
          onClick={() => prompt.prompt().then(() => setPrompt(null))}
          className="self-start rounded-full bg-accent px-5 py-2.5 font-medium text-on-accent"
        >
          {t.install.installNow}
        </button>
      )}
    </Steps>
  );

  if (platform === "other") return <div className="flex flex-col gap-4">{[ios, android]}</div>;
  const other = platform === "ios" ? "android" : "ios";
  return (
    <div className="flex flex-col gap-4">
      {platform === "ios" ? ios : android}
      {showOther ? (
        other === "ios" ? ios : android
      ) : (
        <button type="button" onClick={() => setShowOther(true)} className="self-start text-sm text-muted underline underline-offset-2">
          {t.install.other[other]}
        </button>
      )}
    </div>
  );
}

function Steps({ title, steps, mine, children }: { title: string; steps: readonly string[]; mine: boolean; children?: React.ReactNode }) {
  const t = useT();
  return (
    <section className={`flex flex-col gap-3 rounded-2xl bg-surface p-4 shadow-sm ${mine ? "ring-2 ring-accent" : ""}`}>
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        {title}
        {mine && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">{t.install.yourPhone}</span>}
      </h2>
      <ol className="flex list-decimal flex-col gap-2 ps-5">
        {steps.map((s) => (
          <li key={s}>
            {quotedParts(s).map((part, i) => (
              <span key={i} className={part.quoted ? "whitespace-nowrap" : undefined}>
                {part.text}
              </span>
            ))}
          </li>
        ))}
      </ol>
      {children}
    </section>
  );
}
