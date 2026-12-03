"use client";

import { useState } from "react";
import { useT } from "@/i18n/provider";
import { approveSuggestion, rejectSuggestion } from "./actions";

/**
 * A label photo an AI suggested: the photo and how it will look in the
 * fridge, side by side, with one tap to approve or reject it.
 */
export function Suggestion({ id, url, thumb }: { id: string; url: string | null; thumb: string | null }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "busy" | "approved" | "rejected" | "failed">("idle");

  async function decide(approve: boolean) {
    setState("busy");
    const r = await (approve ? approveSuggestion : rejectSuggestion)(id);
    setState(r.ok ? (approve ? "approved" : "rejected") : "failed");
  }

  if (state === "approved" || state === "rejected") {
    return <p className="text-sm text-muted">{state === "approved" ? t.labels.approved : t.labels.rejected}</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-4">
        {url && (
          <figure className="flex flex-col items-center gap-1">
            {/* A signed, short-lived URL – next/image would try to cache it, so a plain img. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={t.labels.photoAlt} className="h-48 rounded-lg object-contain shadow-sm" />
            <figcaption className="text-xs text-muted">{t.labels.onCard}</figcaption>
          </figure>
        )}
        {thumb && (
          <figure className="flex flex-col items-center gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumb} alt={t.labels.fridgeAlt} className="h-24 w-[72px] rounded-md object-cover shadow-sm" />
            <figcaption className="text-xs text-muted">{t.labels.inFridge}</figcaption>
          </figure>
        )}
      </div>
      <div className="flex items-center gap-4">
        <button
          type="button"
          disabled={state === "busy"}
          onClick={() => decide(true)}
          className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:text-black"
        >
          {t.labels.approve}
        </button>
        <button type="button" disabled={state === "busy"} onClick={() => decide(false)} className="text-sm underline underline-offset-2">
          {t.labels.reject}
        </button>
      </div>
      {state === "failed" && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {t.labels.decideFailed}
        </p>
      )}
    </div>
  );
}
