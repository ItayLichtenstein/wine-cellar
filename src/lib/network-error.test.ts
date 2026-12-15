import { describe, expect, it } from "vitest";
import { isNetworkError, nextRetry, type Retries } from "./network-error";

describe("isNetworkError", () => {
  it("knows how each browser reports a dropped connection", () => {
    for (const m of ["Load failed", "Failed to fetch", "NetworkError when attempting to fetch resource.", "The network connection was lost.", "Connection closed."]) {
      expect(isNetworkError(new TypeError(m)), m).toBe(true);
    }
  });
  it("leaves a real crash alone", () => {
    expect(isNetworkError(new TypeError("undefined is not an object"))).toBe(false);
    expect(isNetworkError(undefined)).toBe(false);
  });
});

describe("nextRetry", () => {
  it("tries three times, then leaves it to the user", () => {
    let kept: Retries | null = null;
    const waits = [100_000, 101_000, 104_000, 111_000].map((now) => {
      const { wait, after } = nextRetry(kept, now);
      kept = after;
      return wait;
    });
    expect(waits).toEqual([300, 2000, 6000, null]);
  });
  it("starts over for a drop much later", () => {
    expect(nextRetry({ used: 3, last: 100_000 }, 200_000).wait).toBe(300);
  });
});
