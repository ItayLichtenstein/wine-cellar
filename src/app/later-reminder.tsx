"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useT } from "@/i18n/provider";
import { googleCalendarUrl, reminderOptions, stamp, type ReminderOption } from "@/lib/reminder";

/**
 * "No time now": one quiet line that opens into three times. The reminder
 * goes into the user's own calendar; we store nothing and send nothing.
 */
export function LaterReminder() {
  const r = useT().reminder;
  const locale = useLocale();
  // Filled on the tap, so the times come from the phone's clock and not the server's.
  const [options, setOptions] = useState<ReminderOption[] | null>(null);
  const [picked, setPicked] = useState<ReminderOption | null>(null);

  // Each tap makes the card taller, and on a phone the next step grew under
  // the bottom bar: bring it into view (scroll-mb: the bar's height).
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!options) return;
    if (!picked) card.current?.focus({ preventScroll: true }); // the tapped line is gone
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.current?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  }, [options, picked]);

  if (!options) {
    return (
      <button
        type="button"
        onClick={() => setOptions(reminderOptions(new Date(), locale === "he" ? 5 : 6))}
        className="hit-44 self-center text-sm text-muted underline underline-offset-2"
      >
        {r.open}
      </button>
    );
  }

  const when = (at: Date) =>
    new Intl.DateTimeFormat(locale === "he" ? "he-IL" : "en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit" }).format(at);
  const link = "rounded-full border border-accent/50 px-4 py-2 text-sm font-medium";

  return (
    <section ref={card} tabIndex={-1} aria-label={r.open} className="scroll-mb-[calc(6rem+var(--nav-safe,0px))] outline-none flex flex-col items-center gap-3 rounded-xl bg-surface p-4 text-center">
      <p className="text-sm">
        {r.ask}
      </p>
      <div role="group" aria-label={r.ask} className="flex flex-wrap justify-center gap-2">
        {options.map((o) => {
          const on = o.choice === picked?.choice;
          return (
            <button
              key={o.choice}
              type="button"
              aria-pressed={on}
              onClick={() => setPicked(o)}
              className={`rounded-full border px-4 py-2 text-sm ${on ? "border-accent bg-accent text-on-accent" : "border-muted/40"}`}
            >
              {r[o.choice]}
            </button>
          );
        })}
      </div>
      {picked && (
        <div className="flex flex-col items-center gap-3" aria-live="polite">
          <p className="text-sm text-muted">{when(picked.at)}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <a href={googleCalendarUrl(picked.at, r.eventTitle, `${r.eventText}\n${window.location.origin}/`)} target="_blank" rel="noreferrer" className={link}>
              {r.google}
            </a>
            <a href={`/api/reminder?at=${stamp(picked.at)}`} className={link}>
              {r.other}
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
