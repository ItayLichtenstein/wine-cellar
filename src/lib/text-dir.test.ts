import { describe, expect, it } from "vitest";
import { textDir } from "./text-dir";

describe("textDir", () => {
  it("follows the first letter, not the app's language", () => {
    expect(textDir("פטי שפיה")).toBe("rtl");
    expect(textDir("Rosé du Castel")).toBe("ltr");
    expect(textDir("2019 Grand Vin")).toBe("ltr");
    expect(textDir("“המעבדה” – Lab")).toBe("rtl");
    expect(textDir("")).toBe("ltr");
  });
});
