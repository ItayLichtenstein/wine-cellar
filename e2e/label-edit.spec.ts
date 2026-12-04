import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { signIn } from "./helpers";

// "Edit the photo": the user cuts a label photo again by hand (an AI's cut
// kept the bottle's shoulder). Dragging the frame must not close the card.
test("the label photo can be cut again by hand, and the card stays open", async ({ page }) => {
  await signIn(page, "en", "friend");
  await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
  const card = page.getByRole("dialog");
  await expect(card).toBeVisible();

  // A photo for the bottle: dark above (the shoulder), light below (the label).
  const photo = await sharp({ create: { width: 600, height: 900, channels: 3, background: "#f2efe6" } })
    .composite([{ input: await sharp({ create: { width: 600, height: 300, channels: 3, background: "#201010" } }).png().toBuffer(), top: 0, left: 0 }])
    .png()
    .toBuffer();
  await card.locator('input[type="file"]').setInputFiles({ name: "label.png", mimeType: "image/png", buffer: photo });
  await expect(card.getByRole("button", { name: "Edit the photo" })).toBeVisible({ timeout: 15_000 });
  const before = await card.getByRole("img", { name: "Wine label" }).getAttribute("src");

  await card.getByRole("button", { name: "Edit the photo" }).click();
  const editor = page.getByRole("dialog", { name: "Edit the photo" });
  await expect(editor).toBeVisible();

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
  // The card shows the new, cut photo.
  await expect.poll(async () => card.getByRole("img", { name: "Wine label" }).getAttribute("src"), { timeout: 15_000 }).not.toBe(before);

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
});

test("Escape closes the photo editor but not the card", async ({ page }) => {
  await signIn(page, "he", "friend");
  await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
  const card = page.getByRole("dialog");
  const edit = card.getByRole("button", { name: "עריכת התמונה" });
  // The bottle has a photo from the test above only when it ran first: add one if needed.
  if (!(await edit.isVisible())) {
    const photo = await sharp({ create: { width: 400, height: 600, channels: 3, background: "#e8e0d0" } }).png().toBuffer();
    await card.locator('input[type="file"]').setInputFiles({ name: "label.png", mimeType: "image/png", buffer: photo });
  }
  await edit.click({ timeout: 15_000 });
  const editor = page.getByRole("dialog", { name: "עריכת התמונה" });
  await expect(editor).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editor).toBeHidden();
  await expect(card).toBeVisible();
});
