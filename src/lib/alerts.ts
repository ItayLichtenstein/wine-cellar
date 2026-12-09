/**
 * Email alerts for the app owner (ADR 0011, update 1). Pure: takes the
 * database snapshot (alert_snapshot()) and returns the alerts that are due.
 * The scheduled job (.github/workflows/alerts.yml) sends them and stores
 * their keys, so the same alert never goes out twice.
 */

export type AlertSnapshot = {
  db_bytes: number;
  label_bytes: number;
  new_users_24h: number;
  busy: { user_id: string; name: string; bottles_added: number; photos: number; ai_changes: number }[];
  /** Keys of the alerts already sent (last 40 days). */
  sent: string[];
  /** Errors on users' devices not emailed yet, newest 20 (migration 65). */
  errors?: ClientError[];
  /** Problem reports from users not emailed yet, newest 20 (migration 67). */
  feedback?: Feedback[];
};

export type ClientError = {
  id: number;
  created_at: string;
  kind: string;
  message: string;
  page: string | null;
  device: string | null;
  version: string | null;
  name: string;
};

export type Feedback = {
  id: number;
  created_at: string;
  message: string;
  page: string | null;
  device: string | null;
  version: string | null;
  name: string;
};

export type Alert = { key: string; subject: string; body: string };

// Supabase Free limits, as on the admin page (src/lib/admin.ts).
const DB_LIMIT = 500_000_000;
const PHOTOS_LIMIT = 1_000_000_000;

/** When to write. A real first import of ~130 bottles stays far below these. */
export const THRESHOLDS = {
  quota: 0.8,
  bottlesPerDay: 300,
  photosPerDay: 150,
  aiChangesPerDay: 500, // filling two fridges with an AI is ~200 in a day: normal, not unusual
  signupsPerDay: 20,
};

/** The alerts that are due now and were not sent yet. Quota alerts once a month, the others once a day. */
export function dueAlerts(s: AlertSnapshot, now: Date, siteUrl: string): Alert[] {
  const month = now.toISOString().slice(0, 7);
  const day = now.toISOString().slice(0, 10);
  const admin = `${siteUrl}/admin`;
  const alerts: Alert[] = [];

  const quota = (key: string, what: string, used: number, limit: number) => {
    if (used < limit * THRESHOLDS.quota) return;
    const pct = Math.floor((used / limit) * 100);
    alerts.push({
      key: `${key}:${month}`,
      subject: `מרתף יין – ${what} הגיע ל־${pct}% מהמכסה החינמית`,
      body: [`${what} תופס ${mb(used)} מתוך ${mb(limit)} MB (${pct}%)`, "כדאי לבדוק מה גדל, ואם צריך לעבור ל־Supabase Pro", admin].join("\n"),
    });
  };
  quota("db", "מסד הנתונים", s.db_bytes, DB_LIMIT);
  quota("photos", "אחסון התמונות", s.label_bytes, PHOTOS_LIMIT);

  for (const u of s.busy) {
    const over = [
      u.bottles_added >= THRESHOLDS.bottlesPerDay && `${u.bottles_added} בקבוקים`,
      u.photos >= THRESHOLDS.photosPerDay && `${u.photos} תמונות`,
      u.ai_changes >= THRESHOLDS.aiChangesPerDay && `${u.ai_changes} שינויי AI`,
    ].filter((x): x is string => Boolean(x));
    if (!over.length) continue;
    alerts.push({
      key: `busy:${u.user_id}:${day}`,
      // A line break in a name would end the subject line (and break the email).
      subject: `מרתף יין – פעילות חריגה של ${u.name.replace(/\s+/g, " ").trim()}`,
      body: [`ב־24 השעות האחרונות: ${over.join(", ")}`, "אפשר לבדוק ולחסום בעמוד הניהול", admin].join("\n"),
    });
  }

  if (s.new_users_24h >= THRESHOLDS.signupsPerDay) {
    alerts.push({
      key: `signups:${day}`,
      subject: `מרתף יין – ${s.new_users_24h} משתמשים חדשים ביממה`,
      body: ["הרבה יותר מהרגיל. אם זה לא בגלל שיתוף מכוון, כדאי לבדוק בעמוד הניהול", admin].join("\n"),
    });
  }

  const errors = s.errors ?? [];
  if (errors.length) {
    // One email for all of them; the key is the newest id, the cursor for the next run.
    const newest = Math.max(...errors.map((e) => e.id));
    alerts.push({
      key: `errors:${newest}`,
      subject: `מרתף יין – ${errors.length === 1 ? "שגיאה אחת" : `${errors.length} שגיאות`} אצל משתמשים`,
      body: [...errors.map(errorLine), "", "הפרטים המלאים נשמרים 30 יום בטבלה client_errors"].join("\n"),
    });
  }

  const reports = s.feedback ?? [];
  if (reports.length) {
    // Same cursor idea as the errors: one email, keyed by the newest id.
    const newest = Math.max(...reports.map((f) => f.id));
    alerts.push({
      key: `feedback:${newest}`,
      subject: `מרתף יין – ${reports.length === 1 ? "דיווח אחד" : `${reports.length} דיווחים`} על בעיה`,
      body: [...reports.map(feedbackLines), "הדיווחים נשמרים 90 יום בטבלה feedback"].join("\n"),
    });
  }

  const sent = new Set(s.sent);
  return alerts.filter((a) => !sent.has(a.key));
}

const KIND = { error: "קריסה", rejection: "פעולה שנכשלה", boundary: "עמוד שלא נטען", load: "כרטיס שלא נטען" } as Record<string, string>;

function errorLine(e: ClientError): string {
  const time = when(e.created_at);
  const oneLine = (x: string | null) => (x ?? "").replace(/\s+/g, " ").trim();
  return [
    `• ${time} – ${oneLine(e.name)} – ${KIND[e.kind] ?? e.kind} בעמוד ${oneLine(e.page) || "?"}`,
    `  ${oneLine(e.message)}`,
    `  ${oneLine(e.device)} · גרסה ${oneLine(e.version) || "?"}`,
  ].join("\n");
}

function when(iso: string): string {
  return new Date(iso).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" });
}

function feedbackLines(f: Feedback): string {
  const oneLine = (x: string | null) => (x ?? "").replace(/\s+/g, " ").trim();
  return [
    `• ${when(f.created_at)} – ${oneLine(f.name)} – בעמוד ${oneLine(f.page) || "?"}`,
    // The user's own words keep their line breaks, indented under the header.
    ...f.message.trim().split(/\r?\n/).map((line) => `  ${line}`),
    `  ${oneLine(f.device)} · גרסה ${oneLine(f.version) || "?"}`,
    "",
  ].join("\n");
}

function mb(bytes: number): string {
  return Math.round(bytes / 1_000_000).toString();
}
