import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { signIn } from "./helpers";

// "Edit the photo": the user cuts a label photo again by hand (an AI's cut
// kept the bottle's shoulder). Dragging the frame must not close the card.
test("the label photo can be cut again by hand, and the card stays open", async ({ page }) => {
  await signIn(page, "en", "friend");
  await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
  // By name: while the editor is open there are two dialogs.
  const card = page.getByRole("dialog", { name: "Bottle details" });
  await expect(card).toBeVisible();

  // A photo for the bottle: dark above (the shoulder), light below (the label).
  const photo = await sharp({ create: { width: 600, height: 900, channels: 3, background: "#f2efe6" } })
    .composite([{ input: await sharp({ create: { width: 600, height: 300, channels: 3, background: "#201010" } }).png().toBuffer(), top: 0, left: 0 }])
    .png()
    .toBuffer();
  const label = card.getByRole("img", { name: "Wine label" });
  const old = (await label.count()) ? await label.getAttribute("src") : null;
  await card.locator('input[type="file"]').setInputFiles({ name: "label.png", mimeType: "image/png", buffer: photo });
  // A new photo opens in the editor at once, before it is saved: the user picks the label first.
  const editor = page.getByRole("dialog", { name: "Edit the photo" });
  await expect(editor).toBeVisible({ timeout: 15_000 });
  // Nothing is saved yet: the card still shows what it had.
  if (old) await expect(label).toHaveAttribute("src", old);
  else await expect(label).toHaveCount(0);

  // Drag the top-left corner down past the dark part.
  const grip = editor.locator('[data-grip="tl"]');
  const g = (await grip.boundingBox())!;
  const img = (await editor.getByRole("img").boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2 + 10, img.y + img.height * 0.4, { steps: 8 });
  await page.mouse.up();
  const frame = (await editor.locator("[data-frame]").boundingBox())!;
  expect(frame.y).toBeGreaterThan(img.y + img.height * 0.3);

  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor).toBeHidden({ timeout: 15_000 });
  await expect(card).toBeVisible();
  // The card shows the photo, saved with the chosen frame.
  await expect(card.getByRole("img", { name: "Wine label" })).toBeVisible({ timeout: 15_000 });
  const before = await card.getByRole("img", { name: "Wine label" }).getAttribute("src");
  expect(before).toMatch(/-f\d+-\d+-\d+-\d+\.(webp|jpg)/);

  // Editing again opens the whole original with the frame on the cut, so the cut can grow back.
  await card.getByRole("button", { name: "Edit the photo" }).click();
  await expect(editor).toBeVisible();
  const again = (await editor.getByRole("img").boundingBox())!;
  const kept = (await editor.locator("[data-frame]").boundingBox())!;
  expect(kept.y).toBeGreaterThan(again.y + again.height * 0.3);
  const top = (await editor.locator('[data-grip="tl"]').boundingBox())!;
  await page.mouse.move(top.x + top.width / 2, top.y + top.height / 2);
  await page.mouse.down();
  await page.mouse.move(top.x + top.width / 2, again.y + 5, { steps: 8 });
  await page.mouse.up();
  expect((await editor.locator("[data-frame]").boundingBox())!.y).toBeLessThan(again.y + again.height * 0.1);
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor).toBeHidden({ timeout: 15_000 });
  await expect.poll(async () => card.getByRole("img", { name: "Wine label" }).getAttribute("src"), { timeout: 15_000 }).not.toBe(before);
});

test("cancelling the editor of a new photo saves nothing", async ({ page }) => {
  await signIn(page, "he", "friend");
  await page.getByRole("button", { name: /(\d{4}|NV), / }).nth(1).tap();
  const card = page.getByRole("dialog", { name: "פרטי בקבוק" });
  await expect(card).toBeVisible();
  const had = await card.getByRole("img", { name: "תווית היין" }).count();
  const photo = await sharp({ create: { width: 400, height: 600, channels: 3, background: "#e8e0d0" } }).png().toBuffer();
  await card.locator('input[type="file"]').setInputFiles({ name: "label.png", mimeType: "image/png", buffer: photo });
  const editor = page.getByRole("dialog", { name: "עריכת התמונה" });
  await expect(editor).toBeVisible({ timeout: 15_000 });
  await editor.getByRole("button", { name: "ביטול" }).click();
  await expect(editor).toBeHidden();
  await expect(card).toBeVisible();
  await expect(card.getByRole("img", { name: "תווית היין" })).toHaveCount(had);
});

test("Escape closes the photo editor but not the card", async ({ page }) => {
  await signIn(page, "he", "friend");
  await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
  const card = page.getByRole("dialog", { name: "פרטי בקבוק" });
  const edit = card.getByRole("button", { name: "עריכת התמונה" });
  // The bottle has a photo from the test above only when it ran first: add one if needed.
  if (!(await edit.isVisible())) {
    const photo = await sharp({ create: { width: 400, height: 600, channels: 3, background: "#e8e0d0" } }).png().toBuffer();
    await card.locator('input[type="file"]').setInputFiles({ name: "label.png", mimeType: "image/png", buffer: photo });
    await page.getByRole("dialog", { name: "עריכת התמונה" }).getByRole("button", { name: "שמירה" }).click();
  }
  await edit.click({ timeout: 15_000 });
  const editor = page.getByRole("dialog", { name: "עריכת התמונה" });
  await expect(editor).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editor).toBeHidden();
  await expect(card).toBeVisible();
});

// A tall label: the frame goes past the photo into the white around it, so the
// whole label fits the fridge thumbnail with white at its sides (ADR 0016).
test("the frame can reach into the white around the photo", async ({ page }) => {
  await signIn(page, "en", "friend");
  await page.getByRole("button", { name: /(\d{4}|NV), / }).nth(2).tap();
  const card = page.getByRole("dialog", { name: "Bottle details" });
  await expect(card).toBeVisible();
  const photo = await sharp({ create: { width: 300, height: 900, channels: 3, background: "#c8b080" } }).png().toBuffer();
  await card.locator('input[type="file"]').setInputFiles({ name: "label.png", mimeType: "image/png", buffer: photo });
  const editor = page.getByRole("dialog", { name: "Edit the photo" });
  await expect(editor).toBeVisible({ timeout: 15_000 });
  const img = (await editor.getByRole("img").boundingBox())!;
  for (const [g, dx] of [["tl", -1], ["br", 1]] as const) {
    const b = (await editor.locator(`[data-grip="${g}"]`).boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    // Far past the photo: the frame stops at the white's edge (sheetPad: 675 for a 1:3 photo).
    await page.mouse.move(b.x + b.width / 2 + dx * img.width, b.y + b.height / 2, { steps: 8 });
    await page.mouse.up();
  }
  const frame = (await editor.locator("[data-frame]").boundingBox())!;
  expect(frame.x).toBeLessThan(img.x - img.width * 0.1);
  expect(frame.x + frame.width).toBeGreaterThan(img.x + img.width * 1.1);
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor).toBeHidden({ timeout: 15_000 });
  await expect(card.getByRole("img", { name: "Wine label" })).toHaveAttribute("src", /-f-675-\d+-1675-\d+\.(webp|jpg)/, { timeout: 15_000 });
});
