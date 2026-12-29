import { expect, test } from "@playwright/test";

const X = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/11.20";

test("in Safari there is no offer to open another browser", async ({ page }) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("button", { name: "לא מצליחים להתחבר? פתחו בדפדפן" })).toHaveCount(0);
});

test.describe("inside another app", () => {
  test.use({ userAgent: X });
  test("sign-in offers the phone's own browser, and the link when that is refused", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "לא מצליחים להתחבר? פתחו בדפדפן" }).tap();
    await expect(page.getByRole("button", { name: "העתקת הקישור" })).toBeVisible({ timeout: 5000 });
  });
});
