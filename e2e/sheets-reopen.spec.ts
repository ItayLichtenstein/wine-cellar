import { expect, test, type Locator, type Page } from "@playwright/test";
import { signIn } from "./helpers";

// A window that was closed once must close again: the mark of closing stayed
// on it, and from the second time on nothing closed it (28 Dec 2026).

/** Every way to close, each after opening it again. */
async function closesEveryTime(page: Page, open: () => Promise<void>, sheet: Locator, close: string) {
  const ways = [
    () => sheet.getByRole("button", { name: close, exact: true }).click(),
    () => page.keyboard.press("Escape"),
    () => page.mouse.click(180, 40), // above the sheet
    () => sheet.getByRole("button", { name: close, exact: true }).click(),
  ];
  for (const way of ways) {
    await open();
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(600); // it has finished sliding up
    await way();
    await expect(sheet).toBeHidden({ timeout: 3000 });
  }
}

test("the list of currencies closes without a choice, every time", async ({ page }) => {
  const EN = "http://en.localhost:3000";
  await page.context().addCookies([{ name: "guide-seen", value: "1", url: EN }]);
  await page.goto(`${EN}/dev-login?as=friend`);
  await page.goto(`${EN}/settings`);
  // The fourth button: "Other", or here the cellar's own ₪, which is not one of the three.
  const other = page.getByRole("group", { name: "Currency" }).getByRole("button").last();
  await closesEveryTime(page, () => other.click(), page.getByRole("dialog", { name: "More currencies" }), "Close");
  await expect(other).toHaveText("₪ ILS"); // nothing was picked
});

test("More closes every time", async ({ page }) => {
  await signIn(page, "he", "friend");
  const more = page.getByRole("navigation").last().getByRole("button", { name: "עוד" });
  await closesEveryTime(page, () => more.click(), page.getByRole("dialog").filter({ visible: true }), "סגירה");
});

test("the report window closes every time", async ({ page }) => {
  await signIn(page, "he", "friend");
  await page.goto("/settings");
  const report = page.getByRole("button", { name: "דיווח על בעיה" }).filter({ visible: true });
  await closesEveryTime(page, () => report.click(), page.getByRole("dialog").filter({ visible: true }), "סגירה");
});
