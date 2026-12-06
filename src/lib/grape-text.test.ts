import { describe, expect, it } from "vitest";
import { cleanGrape } from "./grape-text";

describe("cleanGrape", () => {
  it("a single grape is just the grape", () => {
    expect(cleanGrape("100% קברנה פרנק")).toBe("קברנה פרנק");
    expect(cleanGrape("בעיקר קברנה סוביניון")).toBe("קברנה סוביניון");
    expect(cleanGrape("Cabernet Franc 100%")).toBe("Cabernet Franc");
    expect(cleanGrape("ברברה")).toBe("ברברה");
  });
  it("a blend is its grapes and the word blend, without shares", () => {
    expect(cleanGrape("64% קריניאן, 20% סירה, 16% מורבדר")).toBe("קריניאן, סירה, מורבדר (בלנד)");
    expect(cleanGrape("75% קברנה סוביניון, 25% מרלו")).toBe("קברנה סוביניון, מרלו (בלנד)");
    expect(cleanGrape("Cabernet Sauvignon 60%, Merlot 40% (Blend)")).toBe("Cabernet Sauvignon, Merlot (Blend)");
    expect(cleanGrape("בלנד של קברנה סוביניון, מרלו")).toBe("קברנה סוביניון, מרלו (בלנד)");
    expect(cleanGrape("Blend of Syrah and Grenache")).toBe("Syrah, Grenache (Blend)");
  });
  it("leaves an unknown blend and an empty value alone", () => {
    expect(cleanGrape("בלנד")).toBe("בלנד");
    expect(cleanGrape("Red Blend")).toBe("Red (Blend)");
    expect(cleanGrape("קברנה סוביניון (בלנד)")).toBe("קברנה סוביניון (בלנד)");
    expect(cleanGrape("")).toBe("");
    expect(cleanGrape("  ")).toBe("");
  });
});
