"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { isForeignChange, refreshedJustNow, sessionTag } from "@/lib/own-change";

/**
 * Keeps the screen in sync with the rest of the household: any change to
 * the cellar (by anyone, in any tab, deletes included) reloads the page's
 * server data. The database announces each change on the cellar's private
 * channel (migration 55); the message is only a signal, and the data itself
 * is re-read through the normal RLS-protected queries. Many changes at once
 * (adding 6 bottles) are batched into one refresh.
 */
export function RealtimeRefresh() {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let foreign = false;
    const refresh = (isForeign: boolean) => {
      foreign ||= isForeign;
      clearTimeout(timer);
      timer = setTimeout(() => {
        // This tab's own change already refreshed it (row 95), unless
        // someone else changed something in the same moment (row 96).
        if (foreign || !refreshedJustNow()) router.refresh();
        foreign = false;
      }, 400);
    };

    const channels: ReturnType<typeof supabase.channel>[] = [];
    let stopped = false;
    (async () => {
      const [{ data: cellarId }, { data: auth }] = await Promise.all([supabase.rpc("my_cellar_id"), supabase.auth.getClaims()]);
      if (stopped || !cellarId) return;
      const sessionId = auth?.claims.session_id;
      const mine = typeof sessionId === "string" ? await sessionTag(sessionId) : null;
      // A private channel needs the user's token; only the cellar's members may join it.
      await supabase.realtime.setAuth();
      if (stopped) return;
      channels.push(
        supabase
          .channel(`cellar:${cellarId}`, { config: { private: true } })
          .on("broadcast", { event: "change" }, ({ payload }) => refresh(isForeignChange(payload?.by, mine)))
          .subscribe(),
        // A new friend or a friend request (not tied to one cellar; RLS decides who hears it).
        supabase
          .channel("friend-changes")
          .on("postgres_changes", { event: "*", schema: "public", table: "friend_links" }, () => refresh(true))
          .subscribe(),
      );
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      for (const channel of channels) supabase.removeChannel(channel);
    };
  }, [router]);

  return null;
}
