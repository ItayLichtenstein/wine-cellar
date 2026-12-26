import { describe, expect, it } from "vitest";
import { calendarFile, googleCalendarUrl, parseStamp, reminderOptions, stamp } from "./reminder";

const day = (o: { at: Date }) => [o.at.getDay(), o.at.getHours()];

describe("reminderOptions", () => {
  it("offers tonight, tomorrow evening and the weekend", () => {
    const o = reminderOptions(new Date(2026, 11, 22, 12), 5); // a Tuesday
    expect(o.map((x) => x.choice)).toEqual(["tonight", "tomorrow", "weekend"]);
    expect(day(o[2])).toEqual([5, 10]);
    expect(o[2].at.getDate()).toBe(25);
  });
  it("drops tonight once the evening came, and never offers a time that passed", () => {
    const friday = new Date(2026, 11, 25, 21);
    const o = reminderOptions(friday, 5);
    expect(o.map((x) => x.choice)).toEqual(["tomorrow", "weekend"]);
    expect(o[1].at.getMonth()).toBe(0); // next Friday, 1 January
  });
  it("is Saturday in English", () => {
    expect(day(reminderOptions(new Date(2026, 11, 22, 12), 6)[2])).toEqual([6, 10]);
  });
});

describe("parseStamp", () => {
  const now = new Date("2026-12-22T10:00:00Z");
  it("reads back what stamp wrote", () => {
    const at = new Date("2026-12-25T08:00:00Z");
    expect(parseStamp(stamp(at), now)).toEqual(at);
  });
  it.each([null, "", "20261225", "20261341T080000Z", "20261221T080000Z", "20271225T080000Z", "20261225T080000Z\r\nX:1"])("refuses %j", (s) => {
    expect(parseStamp(s, now)).toBeNull();
  });
});

describe("the calendar entry", () => {
  const at = new Date("2026-12-25T08:00:00Z");
  it("Google: 15 minutes, with the text", () => {
    const q = new URL(googleCalendarUrl(at, "מרתף יין", "a\nb")).searchParams;
    expect(q.get("dates")).toBe("20261225T080000Z/20261225T081500Z");
    expect(q.get("text")).toBe("מרתף יין");
  });
  it("file: no line over 75 bytes, text escaped, and unfolds to the original", () => {
    const file = calendarFile(at, "למלא, את המרתף", "מתחילים מבקבוק אחד, וזה לוקח פחות מדקה\nhttps://example.com/", at);
    for (const line of file.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const whole = file.replace(/\r\n /g, "");
    expect(whole).toContain("SUMMARY:למלא\\, את המרתף\r\n");
    expect(whole).toContain("דקה\\nhttps://example.com/\r\n");
  });
});
