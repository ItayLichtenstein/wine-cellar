"use client";

import { useT } from "@/i18n/provider";
import { useClosedThisVisit } from "./use-closed-this-visit";

/** The connected AI's card shows on every visit, with an X that hides it until the next one. */
export function AiCardClose({ children }: { children: React.ReactNode }) {
  const t = useT();
  const [closed, close] = useClosedThisVisit("ai-card-closed-this-visit");
  if (closed) return null;
  return (
    <div className="relative">
      {children}
      <button
        type="button"
        onClick={close}
        aria-label={t.aiCard.closeForVisit}
        className="absolute -top-2 -end-2 flex size-7 items-center justify-center rounded-full border border-muted/30 bg-background text-muted shadow-sm hover:text-foreground"
      >
        ×
      </button>
    </div>
  );
}
