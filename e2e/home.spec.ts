import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// A new user with no fridge yet saw no way to the AI on the main screen,
// though the AI can set the fridge up itself (user, 5 Dec 2026).
for (const lang of ["he", "en"] as const) {
  test(`a user with no fridge is offered the AI too, and can close the offer (${lang})`, async ({ page }) => {
    await signIn(page, lang, "new");
    await expect(page.locator('a[href="/fridges/new"]')).toBeVisible();
    const card = page.getByRole("link", { name: lang === "he" ? /חברו AI למרתף/ : /Connect an AI to the cellar/ });
    await expect(card).toBeVisible();
    await page.screenshot({ path: `test-results/home-no-fridge-${lang}.png`, fullPage: true });
    await page.getByRole("button", { name: lang === "he" ? "הסתרת ההצעה" : "Hide this suggestion" }).tap();
    await expect(card).toBeHidden();
  });
}
