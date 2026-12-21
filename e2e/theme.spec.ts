import { expect, test, type Page } from "@playwright/test";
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

// The browser's bars (the iPhone status bar, the tab bar, an installed app's
// title bar on a computer) are one flat colour: the page's. So the page's own
// background must be that same flat colour everywhere, at every scroll
// position, with no glow, grain or seam (user, 21 Dec: three rounds of this).
// Checked in pixels: the top rows, and a strip down the page's empty edge,
// on a phone and on a computer, in both looks, at the top, middle and end.
async function worstDifference(page: Page, clip: { x: number; y: number; width: number; height: number }) {
  const png = await page.screenshot({ clip, animations: "disabled" });
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = data;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, img.width, img.height).data;
    const want = getComputedStyle(document.body).backgroundColor.match(/\d+/g)!.map(Number);
    let worst = 0;
    let where = "";
    for (let i = 0; i < px.length; i += 4)
      for (let k = 0; k < 3; k++) {
        const d = Math.abs(px[i + k] - want[k]);
        if (d > worst) [worst, where] = [d, `x ${(i / 4) % img.width}, y ${Math.floor(i / 4 / img.width)}: ${px[i]},${px[i + 1]},${px[i + 2]}`];
      }
    return { worst, where };
  }, `data:image/png;base64,${png.toString("base64")}`);
}

for (const look of ["light", "dark"] as const) {
  for (const [device, size] of [["phone", null], ["computer", { width: 1280, height: 800 }]] as const) {
    test(`the page's background is one flat colour, ${look}, ${device}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: look });
      if (size) await page.setViewportSize(size);
      await signIn(page, "he", "friend");
      await expect(page.locator(".wood").first()).toBeVisible();
      const { width, height } = page.viewportSize()!;
      // No coloured fixed layer may reach the top: iPhone Safari then paints its bar one solid colour.
      // (A computer's side menu is fixed from the top on purpose, in the page's colour.)
      const fixedAtTop = await page.evaluate(() => {
        const painted = (s: CSSStyleDeclaration) =>
          s.display !== "none" && s.visibility !== "hidden" && (s.backgroundImage !== "none" || !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor));
        const found = [...document.querySelectorAll("body *")]
          .filter((el) => {
            if (innerWidth >= 768 && el.classList.contains("app-nav")) return false;
            const s = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return s.position === "fixed" && r.top <= 0 && r.height > 0 && painted(s);
          })
          .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")}`);
        for (const pseudo of ["::before", "::after"]) if (getComputedStyle(document.body, pseudo).position === "fixed") found.push(`body${pseudo}`);
        return found;
      });
      expect(fixedAtTop).toEqual([]);
      // On a computer the side menu (and its border line) is on the right; the page is left of it.
      const pageWidth = size ? Math.floor(await page.locator(".app-nav").evaluate((el) => el.getBoundingClientRect().left)) : width;
      const top = await worstDifference(page, { x: 0, y: 0, width: pageWidth, height: 6 });
      expect(top.worst, top.where).toBeLessThanOrEqual(2);
      // A long page, as a big cellar makes it (the seam of 21 Dec sat one screen down).
      await page.evaluate(() => document.querySelector("main")!.insertAdjacentHTML("beforeend", '<div style="height:300vh"></div>'));
      const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      expect(max).toBeGreaterThan(height * 2);
      for (const at of [0, 0.5, 1]) {
        await page.evaluate((y) => window.scrollTo(0, y), Math.round(max * at));
        await page.waitForTimeout(100);
        // The left edge is empty page in both layouts (the side menu is on the right); the bottom bar is left out.
        const edge = await worstDifference(page, { x: 0, y: 0, width: 6, height: height - 100 });
        expect(edge.worst, `scrolled to ${at}, ${edge.where}`).toBeLessThanOrEqual(2);
      }
    });
  }
}
