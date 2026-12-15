import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// "Take out of the fridge" never worked: the request left out the empty
// place, the database refused it, and the error showed at the top of the
// page, out of sight (found in the interface test, 16 Dec 2026).
test("a bottle taken out of the fridge waits outside, and goes back in", async ({ page }) => {
  await signIn(page, "en", "friend");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const inside = page.locator("button[data-bottle]");
  const before = await inside.count();
  const first = inside.first();
  const [id, zone, slot] = [await first.getAttribute("data-bottle"), await first.getAttribute("data-zone"), await first.getAttribute("data-slot")];
  await first.click();
  await page.getByRole("dialog").getByRole("button", { name: "Move", exact: true }).click();
  await page.getByRole("button", { name: "Take out of the fridge" }).click();
  await expect(inside).toHaveCount(before - 1);
  await page.reload();
  const outside = page.locator("section").filter({ has: page.getByRole("heading", { name: "Outside the fridge" }) }).last();
  await expect(outside).toBeVisible();

  // Back to its place, so the next checks find the cellar as it was.
  await outside.getByRole("button").first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Put in the fridge" }).click();
  await page.locator(`button[data-zone="${zone}"][data-slot="${slot}"]`).click();
  await expect(page.locator(`button[data-bottle="${id}"]`)).toHaveAttribute("data-zone", zone!);
});
