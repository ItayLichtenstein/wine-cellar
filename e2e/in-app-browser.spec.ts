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
    const copy = page.getByRole("button", { name: "העתקת הקישור" });
    await expect(copy).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole("button", { name: "לא מצליחים להתחבר? פתחו בדפדפן" })).toBeVisible(); // can be tried again
  });

  test("an invitation comes along, and a refused copy shows the link", async ({ page }) => {
    const token = "a".repeat(64);
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
    await page.goto(`/join#${token}`);
    await page.getByRole("link", { name: "התחברות" }).tap();
    await page.getByRole("button", { name: "לא מצליחים להתחבר? פתחו בדפדפן" }).tap();
    await page.getByRole("button", { name: "העתקת הקישור" }).tap();
    await expect(page.getByText(`/join#${token}`)).toBeVisible();
  });
});

test.describe("X's browser when it calls itself Safari", () => {
  test("the offer stays after coming back from Google with an error", async ({ page }) => {
    await page.goto("/login", { referer: "https://t.co/abc" });
    const open = page.getByRole("button", { name: "לא מצליחים להתחבר? פתחו בדפדפן" });
    await expect(open).toBeVisible();
    await page.goto("/login?error=auth", { referer: "https://accounts.google.com/" });
    await expect(open).toBeVisible();
  });
});
