import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll } from "./helpers";

// The English-only address (src/lib/site.ts, ADR 0021): same code, other host.
const EN = "http://en.localhost:3000";
const HEBREW = /[֐-׿]/;

test.describe("the English address", () => {
  test.beforeEach(async ({ page }) => {
    // A Hebrew cookie must not matter here.
    await page.context().addCookies([
      { name: "lang", value: "he", url: EN },
      { name: "guide-seen", value: "1", url: EN },
    ]);
  });

  test("login page is English, left to right, also the page shell", async ({ page }) => {
    await page.goto(`${EN}/login`);
    await expect(page.getByRole("heading", { name: "Wine Cellar" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    expect(await page.locator("body").innerText()).not.toMatch(HEBREW);
    expect(await page.title()).not.toMatch(HEBREW);
  });

  test("a new user sees no Hebrew on any page, no language picker and no kosher field", async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto(`${EN}/dev-login?as=new`);
    await expect(page.getByRole("navigation").last()).toBeVisible();
    for (const path of ["/", "/guide", "/guide?first=1", "/fridges/new", "/bottles", "/bottles/new", "/wishlist", "/history", "/stats", "/friends", "/sharing", "/ai", "/import", "/settings", "/privacy", "/terms"]) {
      await page.goto(`${EN}${path}`);
      await expect(page.locator("main").last()).toBeVisible();
      await page.waitForTimeout(400);
      // The dev user's own name is Hebrew: names people typed stay as they are.
      const text = (await page.locator("body").innerText()).replaceAll("משתמש חדש", "");
      expect.soft(text.split("\n").filter((l) => HEBREW.test(l)), path).toEqual([]);
      expect.soft(text, path).not.toMatch(/kosher/i);
      await expectNoSidewaysScroll(page);
    }
    await page.goto(`${EN}/settings`);
    await expect(page.getByRole("heading", { name: "Language" })).toHaveCount(0);
  });
});

test("the Hebrew address is unchanged: Hebrew by default, with the language picker", async ({ page, request }) => {
  await page.context().addCookies([{ name: "guide-seen", value: "1", url: "http://localhost:3000" }]);
  await page.goto("/dev-login");
  await page.goto("/settings");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("radio", { name: "English" })).toBeVisible();
  expect((await (await request.get("/manifest.webmanifest")).json()).lang).toBe("he");
});
