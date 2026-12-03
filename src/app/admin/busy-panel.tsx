"use client";

import { useState } from "react";
import { useT } from "@/i18n/provider";
import { UserActions, type AdminUser } from "./users-panel";

export type BusyUser = { user_id: string; display_name: string; bottles_added: number; photos: number; ai_changes: number };

/**
 * The five most active users of the last 24 hours (bottles added to their
 * cellar, label photos, AI changes). Counts only. Tapping a row opens the
 * same actions as the user list, so an abuser can be blocked from here.
 */
export function BusyPanel({ busy, users }: { busy: BusyUser[]; users: AdminUser[] }) {
  const a = useT().admin;
  const [open, setOpen] = useState<string | null>(null);

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{a.busyTitle}</h2>
      {busy.length === 0 ? (
        <p className="text-sm text-muted">{a.busyEmpty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-muted/15 rounded-xl bg-surface shadow-sm">
          {busy.map((b) => {
            const user = users.find((u) => u.user_id === b.user_id);
            const parts = [
              b.bottles_added > 0 && a.busyBottles(b.bottles_added),
              b.photos > 0 && a.busyPhotos(b.photos),
              b.ai_changes > 0 && a.busyAi(b.ai_changes),
            ].filter(Boolean);
            return (
              <li key={b.user_id}>
                <button
                  type="button"
                  onClick={() => setOpen(open === b.user_id ? null : b.user_id)}
                  aria-expanded={open === b.user_id}
                  disabled={!user}
                  className="flex w-full flex-col items-start gap-0.5 px-3 py-2.5 text-start"
                >
                  <span className="font-medium" dir="auto">
                    {b.display_name}
                  </span>
                  <span className="text-xs text-muted">{parts.join(" · ")}</span>
                </button>
                {open === b.user_id && user && <UserActions user={user} />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
