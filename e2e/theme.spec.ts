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

// iPhone Safari tints its status bar with body's background colour (measured:
// 59% that colour, 41% the page under the bar). While a sheet is open the
// colour is the dimmed one, so the bar is as dark as the dimmed screen; what
// the page shows is painted by the image layer and does not change.
test("while a sheet is open, the page's colour is the dimmed one, in the light look too", async ({ page }) => {
  await signIn(page, "he", "friend");
  const body = () =>
    page.evaluate(() => {
      const s = getComputedStyle(document.body);
      return { color: s.backgroundColor, image: s.backgroundImage };
    });
  expect((await body()).color).toBe("rgb(236, 211, 206)");
  expect((await body()).image).toContain("rgb(236, 211, 206)");
  await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect((await body()).color).toBe("rgb(118, 106, 103)");
  expect((await body()).image).toContain("rgb(236, 211, 206)");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect.poll(async () => (await body()).color).toBe("rgb(236, 211, 206)");
});

// The status bar (iPhone) and the tab bar (Safari on a computer) take the
// page's colour, so the page's own top edge must be exactly that colour,
// with no glow or grain (user, 21 Dec). A fixed layer reaching the top would
// also make iPhone Safari paint its bar one solid colour.
for (const look of ["light", "dark"] as const) {
  test(`the top edge of the page is the page's colour, ${look}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: look });
    await signIn(page, "he", "friend");
    await expect(page.locator(".wood").first()).toBeVisible();
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: page.viewportSize()!.width, height: 6 }, animations: "disabled" });
    const { want, top } = await page.evaluate(async (data) => {
      const img = new Image();
      img.src = data;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext("2d")!;
      g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, img.width, img.height).data;
      let worst = 0;
      const [r, gr, b] = getComputedStyle(document.body).backgroundColor.match(/\d+/g)!.map(Number);
      for (let i = 0; i < px.length; i += 4) worst = Math.max(worst, Math.abs(px[i] - r), Math.abs(px[i + 1] - gr), Math.abs(px[i + 2] - b));
      const fixedAtTop = [...document.querySelectorAll("body *")].some((el) => {
        const s = getComputedStyle(el);
        return s.position === "fixed" && el.getBoundingClientRect().top <= 0 && s.visibility !== "hidden" && s.display !== "none";
      }) || getComputedStyle(document.body, "::before").position === "fixed";
      return { want: worst, top: fixedAtTop };
    }, `data:image/png;base64,${png.toString("base64")}`);
    expect(want).toBeLessThanOrEqual(2);
    expect(top).toBe(false);
  });
}
