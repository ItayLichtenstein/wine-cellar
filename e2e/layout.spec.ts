import { test } from "@playwright/test";
import { expectNoSidewaysScroll, signIn } from "./helpers";

// The main pages, each at an iPhone's width in both languages: nothing may
// stick out sideways (a long name, a wide table, a fixed width).
const PAGES = ["/", "/bottles", "/history", "/stats", "/friends", "/settings", "/ai", "/labels", "/guide"];

for (const lang of ["he", "en"] as const) {
  test(`no page is wider than the phone (${lang})`, async ({ page }) => {
    await signIn(page, lang);
    for (const path of PAGES) {
      await test.step(path, async () => {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await expectNoSidewaysScroll(page);
      });
    }
  });
}

test("a brand-new user's first screens fit the phone", async ({ page }) => {
  await signIn(page, "he", "new");
  await expectNoSidewaysScroll(page);
});
