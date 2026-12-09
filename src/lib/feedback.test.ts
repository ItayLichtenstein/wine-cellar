import { describe, expect, it } from "vitest";
import { FEEDBACK_MAX, toFeedback } from "./feedback";

describe("toFeedback", () => {
  it("keeps the path only, never the query or hash", () => {
    expect(toFeedback("  the fridge is empty  ", "https://x.app/fridges/3?q=secret#a", "iPhone")).toEqual({
      message: "the fridge is empty",
      page: "/fridges/3",
      device: "iPhone",
    });
  });

  it("refuses an empty report", () => {
    expect(toFeedback("   \n ", "https://x.app/", "iPhone")).toBeNull();
  });

  it("cuts a long report and a long device", () => {
    const r = toFeedback("a".repeat(3000), "https://x.app/", "u".repeat(500));
    expect(r?.message).toHaveLength(FEEDBACK_MAX);
    expect(r?.device).toHaveLength(200);
  });

  it("survives a broken address", () => {
    expect(toFeedback("x", "not a url", "ua")?.page).toBe("?");
  });
});
