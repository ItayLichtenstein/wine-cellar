import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ENGLISH_HOST, isEnglishHost } from "./site";

describe("isEnglishHost", () => {
  it("knows the English address, also with a port or capitals", () => {
    expect(isEnglishHost(ENGLISH_HOST)).toBe(true);
    expect(isEnglishHost("en.localhost:3000")).toBe(true);
    expect(isEnglishHost(ENGLISH_HOST.toUpperCase())).toBe(true);
  });
  it("everything else is the Hebrew site: its address, previews, look-alikes, no host", () => {
    for (const host of ["the-wine-cellar-app.vercel.app", "localhost:3000", `${ENGLISH_HOST}.evil.com`, `x-${ENGLISH_HOST}`, "", null, undefined]) {
      expect(isEnglishHost(host)).toBe(false);
    }
  });
  it("public/theme.js, which cannot import it, names the same hosts", () => {
    const script = readFileSync("public/theme.js", "utf8");
    expect(script).toContain(`"${ENGLISH_HOST}"`);
    expect(script).toContain(`"en.localhost"`);
  });
});
