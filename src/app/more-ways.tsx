"use client";

import Link from "@/components/link";
import { useT } from "@/i18n/provider";
import { useAiCardShown } from "./ai-card-gate";

/**
 * What a new cellar is still offered, as small buttons that stay: the big
 * cards (first steps, "connect an AI") go away by themselves after a visit or
 * two, and what they offered must not go with them (user, 26 Dec 2026).
 * `ai`: no AI is connected yet. `aiCard`: this page also has the AI card, so
 * the button waits until that card is gone.
 */
export function MoreWays({ ai, aiCard = false, noFridge = false }: { ai: boolean; aiCard?: boolean; /** The guide then ends at the short form for a first bottle. */ noFridge?: boolean }) {
  const w = useT().home.moreWays;
  const cardShown = useAiCardShown();
  const links = [
    ...(ai && !(aiCard && cardShown) ? [["/ai", w.ai]] : []),
    [noFridge ? "/guide?fridge=no" : "/guide", w.guide],
    ["/import?from=home", w.import],
  ];
  return (
    <div role="group" aria-label={w.label} className="flex flex-wrap justify-center gap-2">
      {links.map(([href, text]) => (
        <Link key={href} href={href} className="hit-44 rounded-full border border-muted/40 px-3 py-1.5 text-sm">
          {text}
        </Link>
      ))}
    </div>
  );
}
