import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withOneRetry, withTimeout } from "./with-timeout";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const never = () => new Promise<number>(() => {});

describe("withTimeout", () => {
  it("passes a quick answer through", async () => {
    await expect(withTimeout(Promise.resolve(1), 100)).resolves.toBe(1);
  });

  it("fails a request that never answers", async () => {
    const p = withTimeout(never(), 100);
    const check = expect(p).rejects.toThrow("timeout");
    await vi.advanceTimersByTimeAsync(100);
    await check;
  });
});

describe("withOneRetry", () => {
  it("tries again after a hang and returns the second answer", async () => {
    const load = vi.fn().mockImplementationOnce(never).mockResolvedValueOnce(2);
    const p = withOneRetry(load, 100);
    await vi.advanceTimersByTimeAsync(100);
    await expect(p).resolves.toBe(2);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("gives up after two hangs", async () => {
    const p = withOneRetry(never, 100);
    const check = expect(p).rejects.toThrow("timeout");
    await vi.advanceTimersByTimeAsync(200);
    await check;
  });
});
