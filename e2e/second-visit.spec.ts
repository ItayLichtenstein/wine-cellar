import { expect, test, type Page } from "@playwright/test";
import { expectNoSidewaysScroll, signIn } from "./helpers";

// What a new user meets after the first bottle (found by an agent playing one, 27 Dec 2026).

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true }).filter({ visible: true });

/** Typed before the page is running, text is not noticed: type again until it holds. */
async function fill(page: Page, label: string, text: string) {
  await expect(async () => {
    await field(page, label).fill(text, { timeout: 1000 });
    await expect(field(page, label)).toHaveValue(text, { timeout: 500 });
  }).toPass();
}

async function addBottle(page: Page, name: string) {
  await page.goto("/bottles/first");
  await page.waitForLoadState("networkidle");
  await fill(page, "יקב", "Test Winery");
  await fill(page, "שם היין", name);
  await page.getByRole("button", { name: "שמירת הבקבוק" }).click();
  await expect(page.getByRole("button", { name: new RegExp(name) }).first()).toBeVisible();
}

async function setUpFridge(page: Page) {
  await page.goto("/fridges/new");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "שמירת המקרר" }).click();
  await expect(page).toHaveURL(/\?fridge=/);
}

const put = (page: Page) => page.getByRole("button", { name: /^הכנס למקרר/ });
const placed = (page: Page) => page.locator("button[data-bottle]");
const freePlace = (page: Page) => page.locator("button[data-zone]:not([data-bottle])").first();

test("bottles are put in one after another, and the cards say so once", async ({ page, context }) => {
  test.setTimeout(90_000);
  await signIn(page, "he", "new");
  await addBottle(page, "First Wine");
  await addBottle(page, "Second Wine");
  await page.evaluate(() => localStorage.removeItem("install-hint-seen"));
  await page.evaluate(() => sessionStorage.removeItem("install-hint-visit"));
  await setUpFridge(page);

  // Large text (the phone's own setting): the button goes under the name.
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const row = page.locator("li", { has: put(page).first() }).first();
  const name = (await row.getByRole("button").first().boundingBox())!;
  const button = (await put(page).first().boundingBox())!;
  expect(name.width).toBeGreaterThan(200);
  expect(button.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
  await page.goto("/");

  // After one bottle, the next one's button is on the screen by itself.
  await page.waitForLoadState("networkidle");
  await put(page).first().click();
  await freePlace(page).click();
  await expect(placed(page)).toHaveCount(1);
  await expect(put(page)).toHaveCount(1);
  await expect(put(page)).toBeInViewport({ ratio: 1 });
  await put(page).click();
  await freePlace(page).click();
  await expect(placed(page)).toHaveCount(2);

  // The home screen hint, below the fridge, counts as seen only once it was on the screen.
  const hint = (p: Page) => p.getByRole("region", { name: "מומלץ! שמרו את האפליקציה במסך הבית" });
  await expect(hint(page)).toBeVisible();
  await expect(hint(page)).not.toBeInViewport();
  const second = await context.newPage();
  await second.goto("/");
  await hint(second).scrollIntoViewIfNeeded();
  await expect.poll(() => second.evaluate(() => localStorage.getItem("install-hint-seen"))).toBe("1");
  await second.close();

  // "First steps", closed, stays closed on the next visit.
  const close = (p: Page) => p.getByRole("button", { name: "סגירת הצעדים הראשונים" });
  const saved = page.waitForResponse((r) => r.url().includes("/rest/v1/profiles") && r.request().method() === "PATCH" && r.ok());
  await close(page).click();
  await saved;
  const third = await context.newPage();
  await third.goto("/");
  await expect(placed(third)).toHaveCount(2);
  await third.waitForLoadState("networkidle");
  await expect(close(third)).toHaveCount(0);
});

test("the offer to undo a drink does not cover the next bottle's card", async ({ page }) => {
  await signIn(page, "he", "new");
  await addBottle(page, "First Wine");
  await addBottle(page, "Second Wine");
  const open = async (name: RegExp) => {
    await page.getByRole("button", { name }).click();
    const card = page.getByRole("dialog");
    await expect(card.getByRole("button", { name: /שתינו/ })).toBeVisible();
    return card;
  };
  let card = await open(/First Wine/);
  await card.getByRole("button", { name: /שתינו/ }).click();
  await card.getByRole("button", { name: "לחיים!" }).click();
  const undo = page.getByRole("status").filter({ hasText: "ביטול" });
  await expect(undo).toBeVisible();
  await expect(page.getByRole("button", { name: /First Wine/ })).toHaveCount(0);
  card = await open(/Second Wine/);
  await expect(undo).toBeVisible();
  // Nothing of the offer is on top of the card: every point of it belongs to the card (or its dimming).
  const box = (await undo.boundingBox())!;
  const covered = await page.evaluate(({ x, y }) => !document.elementFromPoint(x, y)?.closest("[role=status]"), { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  expect(covered).toBe(true);
});

test("a wrong year says what is wrong, and large text fits the full form", async ({ page }) => {
  await signIn(page, "he", "new");
  await addBottle(page, "First Wine");
  await page.getByRole("button", { name: /Test Winery/ }).first().click();
  const card = page.getByRole("dialog");
  await card.getByRole("button", { name: /עריכה/ }).click();
  await card.getByLabel("בציר", { exact: false }).first().fill("1850");
  await card.getByRole("button", { name: "שמירה", exact: true }).click();
  await expect(card.getByText(/שנת הבציר צריכה להיות בין 1900/)).toBeVisible();

  await page.goto("/bottles/new");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await expectNoSidewaysScroll(page);
});

test("on the narrowest phone a shelf of five is seen whole", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await signIn(page, "he", "new");
  await setUpFridge(page);
  const shelf = page.locator("li.wood").filter({ visible: true }).first(); // the form left behind stays in the page, hidden
  const cut = await shelf.locator("div[dir=rtl]").first().evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(cut).toBeLessThanOrEqual(0);
});
