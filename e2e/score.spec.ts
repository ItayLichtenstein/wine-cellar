import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// Before a score is given the slider is faded, with its thumb on 3. A tap exactly
// there changes nothing in the input itself, so it must still give the score 3.0.
test("no score yet: a tap on the faded thumb gives 3.0", async ({ page }) => {
  await signIn(page, "en", "friend");
  await page.goto("/history/new");
  await page.waitForLoadState("networkidle");
  const slider = page.getByRole("slider").first();
  await slider.scrollIntoViewIfNeeded();
  await expect(slider).toHaveAttribute("aria-valuetext", /.+/);
  await slider.click();
  await expect(page.getByRole("status").filter({ hasText: "/ 5" })).toContainText("3.0");
  await expect(slider).not.toHaveAttribute("aria-valuetext", /.+/);
});
