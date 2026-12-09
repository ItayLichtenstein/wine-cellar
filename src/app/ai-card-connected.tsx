"use client";

import Link from "@/components/link";
import { useSyncExternalStore } from "react";
import { AI_PROVIDERS, type AiKey } from "@/lib/ai-providers";
import { AiLogo } from "@/components/ai-logos";
import { useT } from "@/i18n/provider";
import { OpenChat } from "./open-chat";

/**
 * The connected AI on the main screen, with the two tasks as buttons that
 * open its chat with the request already typed. With several connected AIs,
 * a tab per AI (like browser tabs) picks which one the buttons open; the
 * choice is remembered on this device (localStorage, a convenience only).
 */
const PICKED = "ai-card-picked";
const EVENT = "ai-card-pick";

function read(): string | null {
  try {
    return localStorage.getItem(PICKED);
  } catch {
    return null;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

function pick(ai: AiKey) {
  try {
    localStorage.setItem(PICKED, ai);
  } catch {
    // Private mode: the tab still changes, it is just not remembered.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function ConnectedAiCard({ ais, nearlyEmpty }: { ais: AiKey[]; nearlyEmpty: boolean }) {
  const t = useT();
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const ai = ais.find((a) => a === stored) ?? ais[0];
  const p = AI_PROVIDERS[ai];

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-accent/30 bg-surface p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2 text-sm">
        {ais.length === 1 ? (
          <span className="flex items-center gap-2">
            <AiLogo ai={ai} className="size-7" />
            <span>
              <span className="text-muted">{t.aiCard.yourAi}</span> {p.name}
            </span>
          </span>
        ) : (
          // Like browser tabs: the picked AI shows its name, the others only their mark (one row on a phone).
          <div role="tablist" aria-label={t.aiCard.yourAi} className="flex items-center gap-1">
            {ais.map((a) => (
              <button
                key={a}
                type="button"
                role="tab"
                aria-selected={a === ai}
                aria-label={AI_PROVIDERS[a].name}
                title={AI_PROVIDERS[a].name}
                onClick={() => pick(a)}
                className={`flex items-center gap-1.5 rounded-full p-1 ${a === ai ? "bg-accent/20 pe-3 font-medium" : "opacity-70 hover:bg-accent/10 hover:opacity-100"}`}
              >
                <AiLogo ai={a} className="size-6" />
                {a === ai && AI_PROVIDERS[a].name}
              </button>
            ))}
          </div>
        )}
        <Link href="/ai" className="shrink-0 text-muted underline underline-offset-2">
          {t.common.settings}
        </Link>
      </div>
      {nearlyEmpty && (
        <OpenChat url={p.chatUrl(t.ai.requests.fill)} request={t.ai.requests.fill} copy={!p.prefills} title={t.aiCard.fill[0]} text={t.aiCard.fill[1]} />
      )}
      <div className="grid grid-cols-2 gap-2">
        <OpenChat url={p.chatUrl(t.ai.requests.scan)} request={t.ai.requests.scan} copy={!p.prefills} title={t.aiCard.scan[0]} text={t.aiCard.scan[1]} />
        <OpenChat url={p.chatUrl(t.ai.requests.drink)} request={t.ai.requests.drink} copy={!p.prefills} title={t.aiCard.drink[0]} text={t.aiCard.drink[1]} />
      </div>
      {!p.prefills && <p className="text-xs text-muted">{t.aiCard.copied(p.name)}</p>}
    </div>
  );
}
