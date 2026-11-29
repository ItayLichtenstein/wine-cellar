import { getLocale, getT } from "@/i18n/server";
import { intlTag } from "@/i18n/locales";
import type { HistoryEntry } from "@/lib/fridges";
import { formatScore } from "@/lib/wine-extra";
import { HistoryRow } from "./history-row";

/** The bottles a cellar drank, newest first: my own history, or a friend's (read-only). */
export async function HistoryList({ entries, canEdit, empty }: { entries: HistoryEntry[]; canEdit: boolean; empty: string }) {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const dateFormat = new Intl.DateTimeFormat(intlTag(locale), { day: "numeric", month: "long", year: "numeric" });
  if (entries.length === 0) return <p className="text-muted">{empty}</p>;

  return (
    <>
      <p className="text-sm text-muted">{t.history.bottles(entries.length)}</p>
      <ul className="flex flex-col divide-y divide-muted/20 rounded-xl bg-surface shadow-sm">
        {entries.map((e) => (
          <HistoryRow
            key={e.id}
            entry={e}
            canEdit={canEdit}
            date={dateFormat.format(new Date(e.tastedOn))}
            score={e.score !== null ? <Score value={e.score} label={t.history.scoreAria(formatScore(e.score))} /> : t.history.noScore}
          />
        ))}
      </ul>
    </>
  );
}

/** The household's score for the wine, out of 5. */
function Score({ value, label }: { value: number; label: string }) {
  return (
    <span aria-label={label}>
      <span className="text-accent" aria-hidden="true">★</span> <span className="tabular-nums" aria-hidden="true">{formatScore(value)}</span>
    </span>
  );
}
