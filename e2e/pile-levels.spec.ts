import { expect, test, type Page } from "@playwright/test";
import { expectNoSidewaysScroll, signIn } from "./helpers";

// A pile of 3 levels (a user's real fridge), where a level may hold more
// bottles than the one under it, every level has numbered places like a row,
// and the bottles stay when a row becomes a pile.

const bottlesOn = (page: Page) => page.locator("button[data-bottle]").count();
const layout = (page: Page, value: string) => page.getByRole("combobox", { name: "Layout of shelf 1" }).selectOption({ label: value });

test("a new shelf with 3 levels, 6 bottles on top", async ({ page }) => {
  await signIn(page, "en", "new");
  await page.goto("/fridges/new");
  await layout(page, "Pile of 3 layers"); // 3 + 4 + 5
  const top = page.getByRole("group", { name: "Top layer, shelf 1", exact: true });
  for (let i = 0; i < 3; i++) await top.getByRole("button", { name: "More" }).click(); // 3 → 6
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "Save" }).click();
  await page.waitForURL(/\?fridge=/);
  // Shelf 1 as drawn: 6, 4 and 5.
  const shelf = page.locator("ol.mx-auto > li").first();
  await expect(shelf).toBeVisible();
  const rows = await shelf.evaluate((li) => {
    const lines = new Map<number, number[]>();
    for (const el of Array.from(li.querySelectorAll<HTMLElement>(".border-2"))) {
      const r = el.getBoundingClientRect();
      lines.set(Math.round(r.top), [...(lines.get(Math.round(r.top)) ?? []), r.left + r.width / 2]);
    }
    return Array.from(lines.values());
  });
  expect(rows.map((r) => r.length)).toEqual([6, 4, 5]);
  // All levels are drawn at one scale, also when 6 bottles do not fit the phone at full size.
  const step = (r: number[]) => Math.abs(r[1] - r[0]);
  expect(Math.abs(step(rows[0]) - step(rows[1]))).toBeLessThan(2);
  expect(Math.abs(step(rows[0]) - step(rows[2]))).toBeLessThan(2);
  // No bottle sits straight on another one: it rests between two.
  for (const [upper, lower] of [[0, 1], [1, 2]]) {
    for (const x of rows[upper]) for (const y of rows[lower]) expect(Math.abs(x - y)).toBeGreaterThan(8);
  }
  await expectNoSidewaysScroll(page);
});

test("a bottle goes to the middle of a pile, and stays there", async ({ page }) => {
  await signIn(page, "en", "new");
  await page.goto("/fridges/new");
  await layout(page, "Pile");
  await page.getByRole("button", { name: "Save" }).click();
  await page.waitForURL(/\?fridge=/);
  const shelf = page.locator("ol.mx-auto > li").first();
  // The middle of the upper layer: places 1-4, the second from the right.
  await shelf.locator('button[data-slot="2"]').first().click();
  await page.waitForURL(/slot=2/);
  await page.getByLabel("Winery").first().fill("Yatir");
  await page.getByLabel("Wine name").first().fill("Forest");
  await page.locator("form:has(button[data-zone]) button[type=submit].w-full").click();
  await expect(page.getByRole("heading", { name: "Saved" })).toBeVisible();
  await page.goto("/");
  const bottle = page.locator("button[data-bottle]");
  await expect(bottle).toHaveCount(1);
  await expect(bottle).toHaveAttribute("data-slot", "2");
  expect(await shelf.locator("[data-zone]").first().getAttribute("data-zone")).toBe(await bottle.getAttribute("data-zone"));
});

test("a row that becomes a pile keeps its bottles", async ({ page }) => {
  await signIn(page, "en", "friend");
  await expect(page.locator("button[data-bottle]").first()).toBeVisible();
  const before = await bottlesOn(page);
  const edit = async (value: string) => {
    await page.goto("/fridges");
    await page.getByRole("link", { name: "Edit" }).first().click();
    await page.waitForURL(/\/edit/);
    await layout(page, value);
    await expect(page.getByRole("alert").filter({ hasText: "Outside the fridge" })).toHaveCount(0);
    await page.getByRole("button", { name: "Save" }).click();
    await page.waitForURL(/\?fridge=/);
    await expect(page.locator("button[data-bottle]").first()).toBeVisible();
  };
  await edit("Two piles");
  expect(await bottlesOn(page)).toBe(before);
  await edit("Two rows"); // and back, so the other checks find the fridge as it was
  expect(await bottlesOn(page)).toBe(before);
});
