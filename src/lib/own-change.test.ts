import { describe, expect, it, vi } from "vitest";
import { refreshAfterChange, refreshedJustNow } from "./own-change";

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
