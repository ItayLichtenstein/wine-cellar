"use client";

import { useLocale, useT } from "@/i18n/provider";
import { intlTag } from "@/i18n/locales";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ConnectedAi } from "@/lib/ai-grants";
import { createClient } from "@/lib/supabase/client";
import { refreshAfterChange } from "@/lib/own-change";


/**
 * AI assistants the user approved on the consent screen. Disconnecting
 * revokes the grant: Supabase ends that client's sessions and refresh tokens.
 */
export function ConnectedAis({ ais }: { ais: ConnectedAi[] }) {
  const router = useRouter();
  const a = useT().ai;
  const dateFormat = new Intl.DateTimeFormat(intlTag(useLocale()), { day: "numeric", month: "long", year: "numeric" });
  const [failed, setFailed] = useState(false);

  // "Helps manage the cellar" on or off: a row the database guard reads.
  async function setEdit(clientIds: string[], on: boolean) {
    setFailed(false);
    const grants = createClient().from("ai_edit_grants");
    const { error } = on
      ? await grants.upsert(
          clientIds.map((client_id) => ({ client_id })),
          { onConflict: "user_id,client_id", ignoreDuplicates: true },
        )
      : await grants.delete().in("client_id", clientIds);
    if (error) return setFailed(true);
    refreshAfterChange(router);
  }

  async function disconnect(clientIds: string[]) {
    setFailed(false);
    const supabase = createClient();
    for (const clientId of clientIds) {
      const { error } = await supabase.auth.oauth.revokeGrant({ clientId });
      if (error) return setFailed(true);
    }
    // Reconnecting asks again what it may change.
    await supabase.from("ai_edit_grants").delete().in("client_id", clientIds);
    refreshAfterChange(router);
  }

  return (
    <>
      <ul className="flex flex-col divide-y divide-muted/20 rounded-xl bg-surface shadow-sm">
        {ais.map((g) => (
          <li key={g.clientIds[0]} className="flex items-center justify-between gap-2 px-4 py-3">
            <span className="flex flex-col">
              {/* bdi, not dir="auto": a Latin name would otherwise sit on the left of a Hebrew column. */}
              <span className="font-medium">
                <bdi>{g.name}</bdi>
              </span>
              <span className="text-xs text-muted">{a.connectedSince(dateFormat.format(new Date(g.since)))}</span>
              <label className="mt-1 flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={g.canEdit} onChange={(e) => setEdit(g.clientIds, e.target.checked)} className="size-4 accent-[var(--accent)]" />
                {a.editSelfSwitch}
              </label>
            </span>
            <button type="button" onClick={() => disconnect(g.clientIds)} className="text-sm text-muted underline underline-offset-2">
              {a.disconnect}
            </button>
          </li>
        ))}
      </ul>
      {failed && <p className="text-sm text-red-700 dark:text-red-400">{a.disconnectFailed}</p>}
    </>
  );
}
