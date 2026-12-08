import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// The look follows the phone unless the user picks one (decision 4ב).
// The browser bar takes the page's background in every look.
test.use({ colorScheme: "light" });

const LIGHT = "#ecd3ce";
const DARK = "#2a0b12";

test("on a light phone the app is light by default, and a picked look stays", async ({ page }) => {
  await signIn(page, "en", "friend");
  const theme = () => page.evaluate(() => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content);
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await expect.poll(theme).toBe(LIGHT);
  expect(await background()).toBe("rgb(236, 211, 206)");

  // Picking Dark in More: dark at once, the bar too once the sheet closes.
  await page.locator('nav button[aria-haspopup="dialog"]').tap();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("radio", { name: "Automatic" })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("radio", { name: "Dark" }).tap();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  expect(await theme()).toBe(DARK);
  expect(await background()).toBe("rgb(42, 11, 18)");

  // It is remembered on this device.
  await page.reload();
  await expect.poll(theme).toBe(DARK);
  expect(await background()).toBe("rgb(42, 11, 18)");

  // Back to Automatic: light again, like the phone.
  await page.locator('nav button[aria-haspopup="dialog"]').tap();
  await sheet.getByRole("radio", { name: "Automatic" }).tap();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  expect(await theme()).toBe(LIGHT);
  expect(await background()).toBe("rgb(236, 211, 206)");
});
