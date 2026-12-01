import { describe, expect, it } from "vitest";
import { SLOW_MS, slowLine } from "./timing";

describe("slowLine", () => {
  it("stays quiet for a fast step", () => {
    expect(slowLine("home fridges", SLOW_MS - 1, 5)).toBeNull();
  });

  it("names a slow step, its time and the server uptime", () => {
    expect(slowLine("home fridges", 16340.4, 2.2)).toBe("[slow] home fridges 16340ms (server up 2s)");
  });
});
