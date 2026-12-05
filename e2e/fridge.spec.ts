import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// The ring around a drop target (and around a chosen bottle) is drawn 4px
// outside the slot. A shelf's row scrolls sideways, and a scroller clips what
// sticks out of it, so the ring was cut above and below (user's screenshot,
// Android). Every slot has room for its ring inside the row.
test("every slot has room for its ring inside the shelf's row", async ({ page }) => {
  await signIn(page, "en", "friend");
  await expect(page.locator("[data-zone]").first()).toBeVisible();
  const cut = await page.evaluate(() => {
    const out: string[] = [];
    for (const slot of Array.from(document.querySelectorAll<HTMLElement>("[data-zone]"))) {
      let clip: HTMLElement | null = slot.parentElement;
      while (clip && getComputedStyle(clip).overflowX === "visible") clip = clip.parentElement;
      if (!clip || clip === document.body) continue;
      const s = slot.getBoundingClientRect();
      const c = clip.getBoundingClientRect();
      if (s.top - 4 < c.top - 0.5 || s.bottom + 4 > c.bottom + 0.5) out.push(`${slot.dataset.zone}/${slot.dataset.slot}`);
    }
    return out;
  });
  expect(cut).toEqual([]);
});
