/**
 * "No time now": a reminder the user puts in their own calendar. Nothing is
 * stored and nothing is sent by us, so there is nothing to unsubscribe from.
 */
export type ReminderChoice = "tonight" | "tomorrow" | "weekend";
export type ReminderOption = { choice: ReminderChoice; at: Date };

const MINUTES = 15;
const EVENING = 20;
const MORNING = 10;

/** The times on offer, on the user's own clock. The weekend is Friday morning in Hebrew (before Shabbat), Saturday in English. */
export function reminderOptions(now: Date, weekendDay: 5 | 6): ReminderOption[] {
  const at = (days: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour);
  let days = (weekendDay - now.getDay() + 7) % 7;
  if (at(days, MORNING) <= now) days += 7;
  const all: ReminderOption[] = [
    { choice: "tonight", at: at(0, EVENING) },
    { choice: "tomorrow", at: at(1, EVENING) },
    { choice: "weekend", at: at(days, MORNING) },
  ];
  return all.filter((o) => o.at > now);
}

/** 20261225T180000Z: the form both Google Calendar and .ics files read. */
export function stamp(at: Date): string {
  return at.toISOString().replace(/[-:]|\.\d{3}/g, "");
}

/** The time in a link, or null unless it is a real time within the next 60 days. */
export function parseStamp(text: string | null, now: Date): Date | null {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(text ?? "");
  if (!m) return null;
  const at = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`);
  if (Number.isNaN(at.getTime()) || stamp(at) !== text) return null;
  const ahead = at.getTime() - now.getTime();
  return ahead > 0 && ahead < 60 * 24 * 60 * 60 * 1000 ? at : null;
}

const endOf = (at: Date) => new Date(at.getTime() + MINUTES * 60 * 1000);

export function googleCalendarUrl(at: Date, title: string, details: string): string {
  const q = new URLSearchParams({ action: "TEMPLATE", text: title, details, dates: `${stamp(at)}/${stamp(endOf(at))}` });
  return `https://calendar.google.com/calendar/render?${q}`;
}

const escapeText = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** RFC 5545: a line holds at most 75 bytes; the rest goes on, after a space. A Hebrew letter is 2 bytes and is never split. */
function fold(line: string): string {
  const lines = [""];
  let bytes = 0;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    if (bytes + size > 73) {
      lines.push("");
      bytes = 0;
    }
    lines[lines.length - 1] += ch;
    bytes += size;
  }
  return lines.join("\r\n ");
}

/** The same reminder as a calendar file, for Apple's calendar and others. */
export function calendarFile(at: Date, title: string, details: string, now: Date): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Wine Cellar//Reminder//EN",
    "BEGIN:VEVENT",
    `UID:start-${stamp(at)}@wine-cellar`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(at)}`,
    `DTEND:${stamp(endOf(at))}`,
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText(details)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeText(title)}`,
    "TRIGGER:PT0S",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
