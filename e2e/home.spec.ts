import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

const offers = (page: Page, names: { ways: RegExp[]; more: string[] }) =>
  Promise.all([
    ...names.ways.map((name) => expect(page.getByRole("link", { name }).filter({ visible: true })).toBeVisible()),
    ...names.more.map((name) => expect(page.getByRole("link", { name, exact: true }).filter({ visible: true })).toBeVisible()),
  ]);

// The welcome page opens by itself once. What it offers stays on the home
// page while the cellar is empty (user, 26 Dec 2026): on the third visit and
// the fourth, not only on the first two.
for (const lang of ["he", "en"] as const) {
  test(`an empty cellar offers every way to start, on every visit (${lang})`, async ({ page, context }) => {
    await signIn(page, lang, "new");
    const names =
      lang === "he"
        ? { ways: [/מתחילים מבקבוק אחד/, /מגדירים את המקרר/, /נותנים ל־AI/], more: ["מדריך קצר", "ייבוא מאפליקציה אחרת"] }
        : { ways: [/Start with one bottle/, /Set up the fridge/, /Let your AI do it/], more: ["Short guide", "Import from another app"] };
    await offers(page, names);
    // The fridge comes first, until there is one.
    const top = async (name: RegExp) => (await page.getByRole("link", { name }).filter({ visible: true }).boundingBox())!.y;
    expect(await top(names.ways[1])).toBeLessThan(await top(names.ways[0]));
    await page.screenshot({ path: `test-results/home-no-fridge-${lang}.png`, fullPage: true });
    for (let visit = 0; visit < 3; visit++) {
      const next = await context.newPage();
      await next.goto("/");
      await offers(next, names);
      await next.close();
    }
  });
}

test("a new cellar still offers the AI, the guide and the import after the cards are gone", async ({ page, context }) => {
  await signIn(page, "he", "new");
  await page.goto("/bottles");
  await page.getByRole("link", { name: "הוספת בקבוק ראשון" }).click(); // an empty page leads on
  await expect(page).toHaveURL(/bottles\/first/);
  await page.waitForLoadState("networkidle");
  await expect(async () => {
    await page.getByLabel("יקב", { exact: true }).filter({ visible: true }).fill("Test Winery");
    await page.getByLabel("שם היין", { exact: true }).filter({ visible: true }).fill("Test Wine");
    await expect(page.getByLabel("יקב", { exact: true }).filter({ visible: true })).toHaveValue("Test Winery", { timeout: 500 });
  }).toPass();
  await page.getByRole("button", { name: "שמירת הבקבוק" }).click();
  await expect(page.getByRole("heading", { name: /הבקבוקים שלי/ })).toBeVisible();
  const all = { ways: [], more: ["חיבור AI", "מדריך קצר", "ייבוא מאפליקציה אחרת"] };
  await offers(page, all); // bottles, no fridge
  const setUp = (await page.getByRole("link", { name: /מגדירים את המקרר/ }).boundingBox())!;
  expect(setUp.y).toBeLessThan((await page.getByRole("heading", { name: /הבקבוקים שלי/ }).boundingBox())!.y);

  // On a new phone (or an invited partner's), a cellar with something in it is
  // shown as it is, not as an empty one to start.
  await page.context().clearCookies({ name: "guide-seen" });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /הבקבוקים שלי/ })).toBeVisible();
  await expect(page).not.toHaveURL(/guide/);

  await page.goto("/fridges/new");
  await page.waitForLoadState("networkidle");
  await page.locator("form:visible", { has: page.locator("fieldset") }).locator("button[type=submit]").click();
  await expect(page).toHaveURL(/\?fridge=/);
  await offers(page, all); // a bottle waiting beside an empty fridge

  await page.getByRole("button", { name: /^הכנס למקרר/ }).click();
  await page.locator("button[data-zone]:not([data-bottle])").first().click();
  await expect(page.locator("button[data-bottle]")).toHaveCount(1);
  const card = page.getByRole("link", { name: /חברו AI למרתף/ });
  await expect(card).toBeVisible(); // the big cards, for now
  await page.getByRole("button", { name: "הסתרת ההצעה" }).tap();
  await page.getByRole("button", { name: "הבנתי" }).tap();
  await page.getByRole("button", { name: "סגירת הצעדים הראשונים" }).tap();
  await expect(card).toBeHidden();
  await offers(page, all);
  const later = await context.newPage();
  await later.goto("/");
  await offers(later, all);
});

test("closing a card does not bring the keyboard back up over the list", async ({ page }) => {
  await signIn(page, "he", "friend");
  await page.goto("/bottles");
  await page.waitForLoadState("networkidle");
  const search = page.getByRole("searchbox", { name: "חיפוש" }).filter({ visible: true });
  await search.focus();
  // A click by script leaves the search box focused, as a tap on an iPhone does.
  await page.locator("main:visible li button").first().evaluate((row: HTMLElement) => row.click());
  const card = page.getByRole("dialog");
  await expect(card).toBeFocused();
  await card.getByRole("button", { name: "סגירה" }).click();
  await expect(card).toHaveCount(0);
  await expect(search).not.toBeFocused();
});

test("a fridge just set up is on the screen, and going back does not lead to its form", async ({ page }) => {
  await signIn(page, "he", "new");
  await page.getByRole("link", { name: /מגדירים את המקרר/ }).click();
  await expect(page).toHaveURL(/fridges\/new/);
  await page.waitForLoadState("networkidle");
  await page.locator("form:visible", { has: page.locator("fieldset") }).locator("button[type=submit]").click();
  await expect(page).toHaveURL(/\?fridge=/);
  await expect(page.locator("button[data-zone]").first()).toBeInViewport({ ratio: 1 });
  await page.goBack();
  await expect(page).not.toHaveURL(/fridges\/new/); // a second save there made a second fridge
});

test("bottles waiting for the fridge stay in place until the last one is in", async ({ page }) => {
  await signIn(page, "he", "new");
  for (const name of ["One", "Two"]) {
    await page.goto("/bottles/first");
    await page.waitForLoadState("networkidle");
    const field = (label: string) => page.getByLabel(label, { exact: true }).filter({ visible: true });
    await expect(async () => {
      await field("יקב").fill("Test Winery");
      await field("שם היין").fill(name);
      await expect(field("יקב")).toHaveValue("Test Winery", { timeout: 500 });
    }).toPass();
    await page.getByRole("button", { name: "שמירת הבקבוק" }).click();
    await expect(page.getByRole("heading", { name: /הבקבוקים שלי/ })).toBeVisible();
  }
  await page.goto("/fridges/new");
  await page.waitForLoadState("networkidle");
  await page.locator("form:visible", { has: page.locator("fieldset") }).locator("button[type=submit]").click();
  const put = page.getByRole("button", { name: /^הכנס למקרר/ });
  await expect(put).toHaveCount(2);
  await put.first().click();
  await page.locator("button[data-zone]:not([data-bottle])").first().click();
  await expect(put).toHaveCount(1);
  await expect(page.getByRole("link", { name: "מדריך קצר", exact: true })).toBeVisible();
  // Still above the fridge.
  expect((await put.boundingBox())!.y).toBeLessThan((await page.locator("button[data-zone]").first().boundingBox())!.y);
});

test("no page leaves a new user without a way back", async ({ page }) => {
  await signIn(page, "he", "new");
  await page.getByRole("link", { name: "ייבוא מאפליקציה אחרת" }).click();
  await expect(page).toHaveURL(/import/);
  await page.locator("main:visible header").getByRole("link", { name: "המקרר" }).click(); // where they came from
  await expect(page).toHaveURL(/3000\/$/);

  await page.goto("/guide?first=1");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "סיור קצר" }).click();
  await page.getByRole("tab").last().click();
  await page.getByRole("link", { name: "הוספת בקבוק" }).click(); // the short form
  await expect(page).toHaveURL(/bottles\/first\?from=start/);

  await page.goto("/join");
  await page.getByRole("link", { name: "חזרה למקרר" }).click();
  await expect(page).toHaveURL(/3000\/$/);
});
