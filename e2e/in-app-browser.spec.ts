import { expect, test } from "@playwright/test";

const X = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/11.20";

test("in Safari there is no offer to open another browser", async ({ page }) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("button", { name: "פתיחה בדפדפן" })).toHaveCount(0);
});

test.describe("inside another app", () => {
  test.use({ userAgent: X });
  test("sign-in offers the phone's own browser, or a copy of the link", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text: string) => void (document.title = text) } }));
    await page.goto("/login?error=auth");
    await expect(page.getByRole("button", { name: "פתיחה בדפדפן" })).toBeVisible();
    await page.getByRole("button", { name: "העתקת קישור" }).tap();
    await expect(page.getByRole("button", { name: "הועתק" })).toBeVisible();
    await expect(page).toHaveTitle("http://localhost:3000/login"); // without the error of the attempt here
  });

  test("an invitation comes along, and a refused copy shows the link", async ({ page }) => {
    const token = "a".repeat(64);
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
    await page.goto(`/join#${token}`);
    await page.getByRole("link", { name: "התחברות" }).tap();
    await page.getByRole("button", { name: "העתקת קישור" }).tap();
    await expect(page.getByText(`/join#${token}`)).toBeVisible();
  });
});

test.describe("X's browser when it calls itself Safari", () => {
  test("the offer stays after coming back from Google with an error", async ({ page }) => {
    await page.goto("/login", { referer: "https://t.co/abc" });
    const open = page.getByRole("button", { name: "פתיחה בדפדפן" });
    await expect(open).toBeVisible();
    await page.goto("/login?error=auth", { referer: "https://accounts.google.com/" });
    await expect(open).toBeVisible();
  });
});
