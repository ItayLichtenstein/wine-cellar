import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { en } from "@/i18n/en";
import { he } from "@/i18n/he";

// A wrong file name here breaks every shared link's picture, and no page shows it.
describe("the picture of a shared link", () => {
  it.each([["he", he], ["en", en]])("%s has its own file", (lang, t) => {
    expect(t.preview.image).toBe(`/opengraph-image-fridge-${lang}.jpg`);
    expect(existsSync(`public${t.preview.image}`)).toBe(true);
  });
});
