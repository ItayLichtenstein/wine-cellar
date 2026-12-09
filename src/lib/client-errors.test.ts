import { describe, expect, it } from "vitest";
import { reportGate, toReport } from "./client-errors";

const href = "https://cellar.example/fridge/1?bottle=abc";

describe("toReport", () => {
  it("keeps the name, message and stack, and the path without the query", () => {
    const r = toReport("error", new TypeError("x is undefined"), href, "iPhone")!;
    expect(r.message).toBe("TypeError: x is undefined");
    expect(r.detail).toContain("x is undefined");
    expect(r.page).toBe("/fridge/1");
    expect(r.device).toBe("iPhone");
  });

  it("drops noise that is not ours", () => {
    expect(toReport("error", "Script error.", href, "ua")).toBeNull();
    expect(toReport("error", new Error("ResizeObserver loop completed"), href, "ua")).toBeNull();
  });

  it("cuts a long message and reports a non-Error value as text", () => {
    expect(toReport("rejection", "a".repeat(400), href, "ua")!.message).toHaveLength(300);
    expect(toReport("rejection", undefined, href, "ua")!.message).toBe("?");
  });
});

describe("reportGate", () => {
  it("sends the same message once, and at most five in all", () => {
    const pass = reportGate();
    const r = (m: string) => toReport("error", new Error(m), href, "ua")!;
    expect(pass(r("a"))).toBe(true);
    expect(pass(r("a"))).toBe(false);
    expect(["b", "c", "d", "e", "f"].map((m) => pass(r(m)))).toEqual([true, true, true, true, false]);
  });
});
