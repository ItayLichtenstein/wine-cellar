import Link from "@/components/link";
import type { AiKey } from "@/lib/ai-providers";
import { AiLogoStack } from "@/components/ai-logos";
import type { Dictionary } from "@/i18n/dictionaries";
import { getT } from "@/i18n/server";
import { AiCardClose } from "./ai-card-close";
import { AiCardGate } from "./ai-card-gate";
import { ConnectedAiCard } from "./ai-card-connected";

/**
 * The AI on the main screen, in two states:
 * - not connected: one card that says what a connected AI does, and leads to setting it up;
 * - connected: the household's AI by name (a tab per AI when there are
 *   several), with the two tasks as buttons that open its chat.
 * Pending drafts get their own line, since they wait on the user.
 */
export async function AiCard({ connected, pendingDrafts, nearlyEmpty }: { connected: AiKey[]; pendingDrafts: number; nearlyEmpty: boolean }) {
  const t = await getT();
  // Not connected: an invitation that shows twice and can be closed (AiCardGate).
  // Connected: on every visit, with an X that hides it until the next one.
  const card = connected.length ? (
    <AiCardClose>
      <ConnectedAiCard ais={connected} nearlyEmpty={nearlyEmpty} />
    </AiCardClose>
  ) : (
    <AiCardGate>
      <NotConnected nearlyEmpty={nearlyEmpty} t={t} />
    </AiCardGate>
  );
  // Nothing else to say: no wrapper, so a hidden card leaves no empty gap.
  if (pendingDrafts === 0) return card;
  return (
    <section aria-label={t.aiCard.label} className="flex flex-col gap-2">
      {card}
      {pendingDrafts > 0 && (
        <Link href="/ai" className="flex items-center justify-between rounded-xl bg-accent/15 px-4 py-2 text-sm">
          <span>{t.aiCard.pending(pendingDrafts)}</span>
          <span aria-hidden="true">{t.common.forward}</span>
        </Link>
      )}
    </section>
  );
}

function NotConnected({ nearlyEmpty, t }: { nearlyEmpty: boolean; t: Dictionary }) {
  return (
    <Link href="/ai" className="flex flex-col gap-1 rounded-xl border border-accent/30 bg-surface p-4 shadow-sm hover:border-accent">
      <span className="flex items-center justify-between gap-3">
        <span className="font-medium">{t.aiCard.connect}</span>
        <AiLogoStack />
      </span>
      <span className="text-sm text-muted">
        {nearlyEmpty ? (
          <>
            <span className="inline-block">{t.aiCard.emptyText[0]}</span>{" "}
            <span className="inline-block">{t.aiCard.emptyText[1]}</span>
          </>
        ) : (
          <>
            <span className="inline-block">{t.aiCard.fullText[0]}</span>{" "}
            <span className="inline-block">{t.aiCard.fullText[1]}</span>
          </>
        )}
      </span>
      <span className="text-sm text-accent">
        {t.aiCard.withWhich} {t.common.forward}
      </span>
    </Link>
  );
}
