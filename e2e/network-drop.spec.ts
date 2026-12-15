import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// The network dropped in the middle of a live refresh, and the whole page
// turned into the error screen until the user tapped "try again" (a real
// user's iPhone, 15 Dec 2026). The app now tries again by itself.
// Cut in the middle the layout breaks too (global-error.tsx); cut near the end, only the page (error.tsx).
for (const part of [0.5, 0.98]) test(`a refresh cut at ${part * 100}% mends itself`, async ({ page, context }) => {
  await signIn(page, "he", "friend");
  await page.goto("/wishlist");
  await page.waitForLoadState("networkidle");

  // The next data replies to this page are cut.
  let cut = 0;
  await page.route(/\/wishlist/, async (route) => {
    if (cut >= 2 || !route.request().headers()["rsc"]) return route.continue();
    cut++;
    const reply = await route.fetch();
    const body = await reply.text();
    await route.fulfill({ response: reply, body: body.slice(0, Math.floor(body.length * part)) });
  });

  // A change made elsewhere makes this page refresh.
  const wine = `Network drop ${Date.now()}`;
  const other = await context.newPage();
  await other.goto("/wishlist");
  await other.waitForLoadState("networkidle");
  await other.getByLabel("יקב").fill("Test winery");
  await other.getByLabel("שם היין").fill(wine);
  await other.getByRole("button", { name: "הוספה", exact: true }).click();
  await expect(other.getByText(wine)).toBeVisible();

  await expect(page.getByText(wine)).toBeVisible({ timeout: 20_000 });
  expect(cut, "the replies were really cut").toBeGreaterThan(0);
});
