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

// Signed out, on a computer: found by the user on 26 Dec, after checks at a phone's width only.
test("signed out: the picture's bottles fit their shelf, and the texts have a way back and no menu", async ({ page }) => {
  await page.context().addCookies([{ name: "lang", value: "he", url: "http://localhost:3000" }]);
  await page.goto("/login");
  const rows = page.locator('a[href="/demo"] li > div');
  await expect(rows).toHaveCount(2);
  for (const row of await rows.all()) expect(await row.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  for (const path of ["/demo", "/terms", "/privacy"]) {
    await page.goto(path);
    await expect(page.locator("nav.app-nav")).toHaveCount(0);
    await page.getByRole("link", { name: "חזרה", exact: true }).click();
    await expect(page).toHaveURL(/\/login/);
  }
});

test("a card comes from below the screen, and goes all the way out", async ({ page }) => {
  await page.goto("/demo");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /Tignanello 2003/ }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  // Measured, not watched: frames are skipped on a busy computer.
  const { rest, start, end } = await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>(".sheet-up")!;
    const top = () => card.getBoundingClientRect().top;
    const rise = card.getAnimations()[0];
    rise.pause();
    rise.currentTime = 0;
    const start = top();
    rise.finish();
    const rest = top();
    card.parentElement!.click(); // the dark page around it
    return { rest, start, end: rest + parseFloat(card.style.transform.replace("translateY(", "")) };
  });
  expect(rest, "in the middle of the screen").toBeLessThan(500);
  expect(start, "rises from below the edge").toBeGreaterThanOrEqual(800);
  expect(end, "goes down below the edge").toBeGreaterThanOrEqual(800);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the keyboard goes into a card and back, and every way to close slides it away", async ({ page }) => {
  await page.goto("/demo");
  await page.waitForLoadState("networkidle");
  const bottle = page.getByRole("button", { name: /Tignanello 2003/ }).first();
  for (const close of ["Escape", "x"]) {
    await bottle.focus();
    await page.keyboard.press("Enter");
    const card = page.getByRole("dialog");
    await expect(card).toBeFocused();
    await card.getByRole("button").focus(); // its only control
    await page.keyboard.press("Tab"); // stays in the card
    await expect(card.getByRole("button")).toBeFocused();
    if (close === "x") await card.getByRole("button").click();
    else await page.keyboard.press("Escape");
    await expect(page.locator(".sheet-closing")).toHaveCount(1); // on its way down, not gone at once
    await expect(card).toHaveCount(0);
    await expect(bottle).toBeFocused();
  }
});

test("on a computer the save button ends the form, and does not float over it", async ({ page }) => {
  await signIn(page, "he", "friend");
  for (const path of ["/bottles/new", "/fridges/new"]) {
    await page.goto(path);
    const form = page.locator("form:visible", { has: page.locator("fieldset") });
    const save = await form.locator("button[type=submit]").boundingBox();
    const last = await form.locator("input:visible, textarea:visible, select:visible").last().boundingBox();
    expect(save!.y, path).toBeGreaterThanOrEqual(last!.y + last!.height);
  }
});
