import { expect, test } from "@playwright/test";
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

test("a new user first picks how to start, and the tour is one of the ways", async ({ page }) => {
  await signIn(page, "en", "new");
  await page.context().clearCookies({ name: "guide-seen" });
  await page.goto("/");
  await expect(page).toHaveURL(/guide\?first=1/);
  await expect(page.getByRole("link", { name: /Set up the fridge/ })).toHaveAttribute("href", "/fridges/new?from=start");
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "A short tour" }).click();
  await expect(page.getByRole("tablist")).toBeVisible();
  // Seen once: the home page no longer sends them here.
  await page.goto("/");
  await expect(page).toHaveURL(/localhost:3000\/$/);
});

// An iPhone gives the page its safe areas (the rounded corners, the home bar)
// only with viewport-fit=cover: without it the bottom bar was cut at its corners.
test("the page asks for the iPhone's safe areas, and the bottom bar keeps out of them", async ({ page }) => {
  await signIn(page, "he");
  const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
  expect(viewport).toContain("viewport-fit=cover");
  // The bar pads its bottom by part of the safe area (--nav-safe, globals.css).
  const rule = await page.evaluate(() => {
    const nav = document.querySelector("nav[aria-label]")!;
    return [...nav.classList].join(" ");
  });
  expect(rule).toContain("pb-[var(--nav-safe)]");
  // The shared offset: the safe area less 18px (0 here; 16px on an iPhone without a home button).
  const css = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--nav-safe"));
  expect(css).toContain("1.125rem");
});
