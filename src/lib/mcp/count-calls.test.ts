import { describe, expect, it } from "vitest";
import { countToolCalls } from "./count-calls";

describe("countToolCalls", () => {
  it("counts tool calls only, in one message or a batch", () => {
    expect(countToolCalls({ jsonrpc: "2.0", method: "tools/call", id: 1 })).toBe(1);
    expect(countToolCalls({ jsonrpc: "2.0", method: "tools/list", id: 1 })).toBe(0);
    expect(countToolCalls([{ method: "tools/call" }, { method: "initialize" }, { method: "tools/call" }])).toBe(2);
    expect(countToolCalls(null)).toBe(0);
  });
});
