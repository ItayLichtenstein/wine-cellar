import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// A phone closes the live connection while the app is in the background, and
// a change made then (the AI adding bottles while the user is in the chat
// app) never reached the screen (user report, 11 Dec). Back on screen, the
// app now asks when the cellar last changed and reloads if it missed it.
test("a change made while the app was in the background shows up on return", async ({ page, context }) => {
  // Stand-in for the background: the live messages stop reaching this page.
  let asleep = false;
  await page.routeWebSocket(/realtime/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((message) => {
      if (!asleep) ws.send(message);
    });
  });

  await signIn(page, "he", "friend");
  await page.goto("/wishlist");
  const wine = `Catch up ${Date.now()}`;
  await expect(page.getByText(wine)).toHaveCount(0);

  asleep = true;
  // The same user adds a wine elsewhere (another tab, the AI).
  const other = await context.newPage();
  await other.goto("/wishlist");
  // Typing before the page is live (a cold CI server) would be lost.
  await other.waitForLoadState("networkidle");
  await other.getByLabel("יקב").fill("Test winery");
  await other.getByLabel("שם היין").fill(wine);
  await other.getByRole("button", { name: "הוספה", exact: true }).click();
  await expect(other.getByText(wine)).toBeVisible();
  await other.close();

  // Nothing arrived while asleep.
  await page.waitForTimeout(1500);
  await expect(page.getByText(wine)).toHaveCount(0);

  // Back on screen.
  asleep = false;
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByText(wine)).toBeVisible();
});
