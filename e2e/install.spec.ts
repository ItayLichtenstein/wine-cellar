import { devices, expect, test } from "@playwright/test";
import { signIn } from "./helpers";

const IPHONE = { name: "אייפון", exact: false };
const ANDROID = { name: "אנדרואיד", exact: false };

test("the home screen steps are for the phone in hand, the other phone one tap away", async ({ page }) => {
  await signIn(page, "he", "friend");
  await page.goto("/install");
  const visible = (o: { name: string; exact: boolean }) => page.getByRole("heading", { ...o, level: 2 }).filter({ visible: true });
  await expect(visible(ANDROID)).toHaveCount(0);
  await expect(visible(IPHONE)).toBeVisible();
  await page.getByRole("button", { name: "יש לי אנדרואיד" }).tap();
  await expect(visible(ANDROID)).toBeVisible();
});

test.describe("on Android", () => {
  test.use({ userAgent: devices["Pixel 7"].userAgent });
  test("the Android steps come alone", async ({ page }) => {
    await signIn(page, "he", "friend");
    await page.goto("/install");
    await expect(page.getByRole("heading", { ...IPHONE, level: 2 }).filter({ visible: true })).toHaveCount(0);
    await expect(page.getByRole("heading", { ...ANDROID, level: 2 }).filter({ visible: true })).toBeVisible();
  });
});

test.describe("on a computer", () => {
  test.use({ userAgent: devices["Desktop Chrome"].userAgent, viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  test("both phones are explained", async ({ page }) => {
    await signIn(page, "he", "friend");
    await page.goto("/install");
    for (const phone of [IPHONE, ANDROID]) await expect(page.getByRole("heading", { ...phone, level: 2 }).filter({ visible: true })).toBeVisible();
  });
});
