import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// On a computer (decision 5ב): the navigation is a side menu at the start of
// the page, the content sits beside it, and a bottle's card is a dialog in
// the middle of the screen. The phone keeps the bottom bar (sheets.spec.ts).
test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

for (const lang of ["he", "en"] as const) {
  test(`a side menu, content beside it, the card in the middle (${lang})`, async ({ page }) => {
    await signIn(page, lang, "friend");
    const nav = (await page.locator("nav.app-nav").boundingBox())!;
    const main = (await page.locator("main").boundingBox())!;
    // Full height, at the start side: right in Hebrew, left in English.
    expect(nav.height).toBeGreaterThanOrEqual(799);
    if (lang === "he") {
      expect(nav.x + nav.width).toBeCloseTo(1280, 0);
      expect(main.x + main.width).toBeLessThanOrEqual(nav.x);
    } else {
      expect(nav.x).toBe(0);
      expect(main.x).toBeGreaterThanOrEqual(nav.width);
    }
    // Everything is in the side menu itself: no "More" button that opens a sheet.
    const menu = page.locator("nav.app-nav");
    await expect(menu.getByRole("button", { name: lang === "he" ? "עוד" : "More" })).toBeHidden();
    await expect(menu.getByRole("link", { name: lang === "he" ? "הגדרות" : "Settings" })).toBeVisible();
    await expect(menu.getByRole("link", { name: lang === "he" ? "היסטוריה ודירוגים" : "History and ratings" })).toBeVisible();
    // Used once: in Settings, not in the side menu.
    await expect(menu.getByRole("link", { name: lang === "he" ? "מדריך למתחילים" : "Beginner's guide" })).toBeHidden();

    await page.getByRole("button", { name: /(\d{4}|NV), / }).first().click();
    const card = page.getByRole("dialog");
    await expect(card).toBeVisible();
    await page.waitForTimeout(700); // the rise
    const box = (await card.boundingBox())!;
    const above = box.y;
    const below = 800 - (box.y + box.height);
    expect(Math.abs(above - below), "as much room above the card as below it").toBeLessThan(24);
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
  });
}
