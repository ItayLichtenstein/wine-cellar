import { describe, expect, it, vi } from "vitest";
import { isForeignChange, refreshAfterChange, refreshedJustNow, sessionTag } from "./own-change";

describe("own change", () => {
  it("an event right after this tab refreshed itself is skipped, a later one is not", () => {
    const router = { refresh: vi.fn() };
    const t = Date.now();
    refreshAfterChange(router);
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(refreshedJustNow(t + 700)).toBe(true);
    expect(refreshedJustNow(t + 3000)).toBe(false);
  });
});

describe("session tag", () => {
  it("matches the hash the database puts on each change", async () => {
    // left(encode(sha256('session-1'), 'hex'), 16) in Postgres (cellar_broadcast_test.sql)
    expect(await sessionTag("session-1")).toBe("84097828fc31a8c8");
  });

  it("only this session's own change counts as its own", () => {
    expect(isForeignChange("abc", "abc")).toBe(false);
    expect(isForeignChange("def", "abc")).toBe(true);
    expect(isForeignChange(null, "abc")).toBe(true); // a scheduled job, no session
    expect(isForeignChange("abc", null)).toBe(true); // our session unknown: refresh to be safe
  });
});
