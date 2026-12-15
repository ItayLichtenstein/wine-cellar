import { expect, test, type Page } from "@playwright/test";
import { expectNoSidewaysScroll, signIn } from "./helpers";

// A pile of 3 levels (a user's real fridge), where a level may hold more
// bottles than the one under it, and the bottles stay when a row becomes one.

const bottlesOn = (page: Page) => page.locator("button[data-bottle]").count();
const more = (page: Page, group: string, times: number, button = "More") =>
  (async () => {
    for (let i = 0; i < times; i++) await page.getByRole("group", { name: group, exact: true }).getByRole("button", { name: button }).click();
  })();

test("a new shelf with 3 levels, 6 bottles on top", async ({ page }) => {
  await signIn(page, "en", "new");
  await page.goto("/fridges/new");
  await more(page, "Levels, Back, shelf 1", 2);
  await more(page, "Back pile, top, shelf 1", 3); // 3 → 6
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "Save" }).click();
  await page.waitForURL(/\?fridge=/);
  // Shelf 1 as drawn: 6, 4 and 5 at the back, a row of 5 in front.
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
  expect(rows.map((r) => r.length)).toEqual([6, 4, 5, 5]);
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

test("a row that becomes a pile keeps its bottles", async ({ page }) => {
  await signIn(page, "en", "friend");
  await expect(page.locator("button[data-bottle]").first()).toBeVisible();
  const before = await bottlesOn(page);
  const edit = async (levels: number, button: "More" | "Fewer") => {
    await page.goto("/fridges");
    await page.getByRole("link", { name: "Edit" }).first().click();
    await page.waitForURL(/\/edit/);
    await more(page, "Levels, Back, shelf 1", levels, button);
    await expect(page.getByRole("alert").filter({ hasText: "Outside the fridge" })).toHaveCount(0);
    await page.getByRole("button", { name: "Save" }).click();
    await page.waitForURL(/\?fridge=/);
    await expect(page.locator("button[data-bottle]").first()).toBeVisible();
  };
  await edit(2, "More");
  expect(await bottlesOn(page)).toBe(before);
  await edit(2, "Fewer"); // and back, so the other checks find the fridge as it was
  expect(await bottlesOn(page)).toBe(before);
});
