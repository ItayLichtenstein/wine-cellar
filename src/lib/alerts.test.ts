import { describe, expect, it } from "vitest";
import { dueAlerts, type AlertSnapshot } from "./alerts";

const now = new Date("2026-12-03T10:00:00Z");
const site = "https://cellar.example";
const quiet: AlertSnapshot = { db_bytes: 30_000_000, label_bytes: 80_000_000, new_users_24h: 1, busy: [], sent: [] };

describe("dueAlerts", () => {
  it("a quiet day sends nothing", () => {
    expect(dueAlerts(quiet, now, site)).toEqual([]);
  });

  it("the database at 80% of the free plan sends one alert for the month", () => {
    const [a] = dueAlerts({ ...quiet, db_bytes: 410_000_000 }, now, site);
    expect(a.key).toBe("db:2026-12");
    expect(a.subject).toContain("82%");
    expect(a.body).toContain(`${site}/admin`);
  });

  it("photos just under 80% send nothing", () => {
    expect(dueAlerts({ ...quiet, label_bytes: 799_000_000 }, now, site)).toEqual([]);
  });

  it("an alert already sent is not sent again", () => {
    expect(dueAlerts({ ...quiet, db_bytes: 410_000_000, sent: ["db:2026-12"] }, now, site)).toEqual([]);
  });

  it("a user over a threshold gets a daily alert that names only the counts over it", () => {
    const busy = [
      { user_id: "u1", name: "דנה", bottles_added: 320, photos: 10, ai_changes: 5 },
      { user_id: "u2", name: "רגיל", bottles_added: 60, photos: 40, ai_changes: 60 },
    ];
    const alerts = dueAlerts({ ...quiet, busy }, now, site);
    expect(alerts.map((a) => a.key)).toEqual(["busy:u1:2026-12-03"]);
    expect(alerts[0].body).toContain("320 בקבוקים");
    expect(alerts[0].body).not.toContain("תמונות");
  });

  it("a line break in a name does not reach the subject line", () => {
    const busy = [{ user_id: "u1", name: "שם\r\nBcc: x", bottles_added: 400, photos: 0, ai_changes: 0 }];
    expect(dueAlerts({ ...quiet, busy }, now, site)[0].subject).not.toMatch(/[\r\n]/);
  });

  it("many sign-ups in a day send an alert", () => {
    expect(dueAlerts({ ...quiet, new_users_24h: 25 }, now, site).map((a) => a.key)).toEqual(["signups:2026-12-03"]);
  });
  it("does not write about a normal fridge fill-in with an AI (about 200 changes), only from 500", () => {
    const one = (ai_changes: number) => dueAlerts({ ...quiet, busy: [{ user_id: "u1", name: "x", bottles_added: 0, photos: 0, ai_changes }] }, now, site);
    expect(one(201)).toEqual([]);
    expect(one(500)).toHaveLength(1);
  });


  it("errors on users' devices go out in one email keyed by the newest id", () => {
    const e = (id: number) => ({ id, created_at: "2026-12-03T09:00:00Z", kind: "load", message: "Timed\nout", page: "/", device: "iPhone", version: "abc1234", name: "דנה" });
    const [a] = dueAlerts({ ...quiet, errors: [e(7), e(9)] }, now, site);
    expect(a.key).toBe("errors:9");
    expect(a.subject).toContain("2 שגיאות");
    expect(a.body).toContain("כרטיס שלא נטען");
    expect(a.body).toContain("Timed out");
    expect(dueAlerts({ ...quiet, errors: [] }, now, site)).toEqual([]);
  });

  it("problem reports go out in one email keyed by the newest id, the user's words in full", () => {
    const f = (id: number) => ({ id, created_at: "2026-12-03T09:00:00Z", message: "The fridge\nis empty", page: "/fridges/3", device: "iPhone", version: "abc1234", name: "דנה" });
    const [a] = dueAlerts({ ...quiet, feedback: [f(4), f(6)] }, now, site);
    expect(a.key).toBe("feedback:6");
    expect(a.subject).toContain("2 דיווחים");
    expect(a.body).toContain("  The fridge\n  is empty");
    expect(a.body).toContain("/fridges/3");
    expect(dueAlerts({ ...quiet, feedback: [f(6)], sent: ["feedback:6"] }, now, site)).toEqual([]);
  });
});
