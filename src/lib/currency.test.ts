import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it, vi } from "vitest";
import { he } from "@/i18n/he";
import { CURRENCIES, type Currency, currencyOf, currencySymbol, inCurrency, money } from "./currency";

describe("currency", () => {
  it("nothing stored, or something unknown, is shekels", () => {
    for (const v of [null, undefined, "", "XXX", "toString", "ILS"]) expect(currencySymbol(v)).toBe("₪");
    expect(currencySymbol("USD")).toBe("$");
  });
  it("finds the code of a sign", () => {
    expect(currencyOf("€")).toBe("EUR");
    expect(currencyOf("₪")).toBe("ILS");
  });
  it("rewrites a text's sign, and leaves a shekel cellar's text as it is", () => {
    expect(inCurrency("We paid (₪)", "$")).toBe("We paid ($)");
    expect(inCurrency(he.bottleForm.paid, "₪")).toBe(he.bottleForm.paid);
  });
  it("every sign is different, so a price says its currency", () => {
    expect(new Set(Object.values(CURRENCIES)).size).toBe(Object.keys(CURRENCIES).length);
    for (const c of Object.keys(CURRENCIES) as Currency[]) expect(currencyOf(CURRENCIES[c])).toBe(c);
  });
  it("a sign made of letters keeps a space before the amount", () => {
    expect(money(1250, "CHF")).toBe("CHF 1,250");
    expect(money(1250, "A$")).toBe("A$1,250");
    expect(inCurrency("bought for ₪120 each (₪)", "CHF")).toBe("bought for CHF 120 each (CHF)");
  });
  it("writes amounts", () => {
    expect(money(1250.4)).toBe("₪1,250");
    expect(money(12.5, "£", 1)).toBe("£12.5");
  });
});

/** Everything an AI is told before its first call: instructions and tools, over a real connection. */
async function told(symbol?: "$" | "₪"): Promise<string> {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test");
  const { buildMcpServer } = await import("./mcp/server");
  const server = buildMcpServer({ db: {} as never, cellarId: "c", siteUrl: "https://x", canEdit: true, ...(symbol && { symbol }) });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client.getInstructions() + JSON.stringify((await client.listTools()).tools);
}

describe("what the AI is told about prices", () => {
  it("a shekel cellar: as always", async () => {
    const text = await told();
    expect(text).toContain("(Israeli shops first, in ₪)");
    expect(text.match(/Per bottle, in ₪/g)).toHaveLength(2);
  });
  it("another currency: no shekels, and no Israeli prices first", async () => {
    const text = await told("$");
    expect(text).toContain("typical price on the web (in $)");
    expect(text).not.toMatch(/₪|Israeli shops first/);
  });
});
