import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// Before a score is given the slider shows no thumb (it looked as if 3 was
// chosen). A tap exactly on the hidden 3 changes nothing in the input itself,
// so it must still give the score 3.0.
test("no score looks empty, and a tap in the middle gives 3.0", async ({ page }) => {
  await signIn(page, "en", "friend");
  await page.goto("/history/new");
  await page.waitForLoadState("networkidle");
  const slider = page.getByRole("slider").first();
  await expect(slider).toHaveClass(/range-empty/);
  await slider.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/score-empty.png" });
  await slider.click();
  await expect(slider).not.toHaveClass(/range-empty/);
  await expect(page.getByRole("status").filter({ hasText: "/ 5" })).toContainText("3.0");
  await page.screenshot({ path: "test-results/score-set.png" });
});
