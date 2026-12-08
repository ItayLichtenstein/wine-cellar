import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

for (const lang of ["he", "en"] as const) {
  test.describe(`sheets (${lang})`, () => {
    test("the More sheet opens at its top and stays in place", async ({ page }) => {
      await signIn(page, lang);
      const more = page.locator('nav button[aria-haspopup="dialog"]');
      await more.tap();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      // Safari focuses its own pick inside a dialog and scrolled the sheet (PR 291).
      const panel = dialog.locator("> div").first();
      await page.waitForTimeout(500);
      expect(await panel.evaluate((el) => el.scrollTop)).toBe(0);
      // The sheet itself holds the focus, not a button or link inside it:
      // iPhone Safari scrolled to the control it picked (PR 291).
      expect(await panel.evaluate((el) => document.activeElement === el), "focus should be on the sheet itself").toBe(true);
      const box = await panel.boundingBox();
      const viewport = page.viewportSize()!;
      // The sheet sits at the bottom and fits on the screen.
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      // Opening again (the sheet stays mounted) starts at the top again.
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await more.tap();
      await expect(dialog).toBeVisible();
      expect(await panel.evaluate((el) => el.scrollTop)).toBe(0);
    });

    test("the More sheet slides up without ever being drawn above its place", async ({ page }) => {
      await signIn(page, lang);
      // Every frame of the opening: where the sheet is drawn and how far the
      // dialog around it is scrolled. Safari scrolled the dialog while the
      // sheet slid up, so it showed above its place, then jumped (row 108).
      await page.evaluate(() => {
        const w = window as unknown as { tops: { top: number; scroll: number; t: number }[] };
        w.tops = [];
        document.addEventListener("touchstart", () => {
          const t0 = performance.now();
          const tick = () => {
            const d = [...document.querySelectorAll("dialog")].find((x) => x.open);
            const panel = d?.firstElementChild;
            if (d && panel) w.tops.push({ top: panel.getBoundingClientRect().top, scroll: d.scrollTop, t: performance.now() - t0 });
            if (performance.now() - t0 < 1500) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }, { capture: true, once: true });
      });
      await page.locator('nav button[aria-haspopup="dialog"]').tap();
      await page.waitForTimeout(1700);
      const tops = await page.evaluate(() => (window as unknown as { tops: { top: number; scroll: number; t: number }[] }).tops);
      expect(tops.length).toBeGreaterThan(3);
      const final = tops[tops.length - 1].top;
      for (const f of tops) {
        expect(f.scroll, "the dialog never scrolls").toBe(0);
        expect(f.top, "the sheet is never drawn above where it ends").toBeGreaterThanOrEqual(final - 1);
      }
      // It rises gradually, so it can be seen (rows 111, 114): after 100ms it
      // has covered less than half the way (the old curve: three quarters,
      // which looked like a jump), and it is still on its way after 300ms.
      const start = tops[0].top;
      const at100 = tops.filter((f) => f.t <= 100).at(-1) ?? tops[0];
      expect((start - at100.top) / (start - final), "less than half the way after 100ms").toBeLessThan(0.5);
      // When it first reaches its place (not the last frame seen moving: on a
      // slow CI machine frames are sparse, and the last one may come early).
      const arrived = tops.find((f) => f.top <= final + 2)!;
      expect(arrived.t, "the sheet is still rising after 300ms").toBeGreaterThan(300);
    });

    test("a bottle's card opens on tap, fits the screen and closes", async ({ page }) => {
      await signIn(page, lang, "friend");
      const bottle = page.getByRole("button", { name: /(\d{4}|NV), / }).first();
      await bottle.tap();
      const card = page.getByRole("dialog");
      await expect(card).toBeVisible();
      // The card shows this bottle's year: its data came back (bottle_card, row 102).
      const year = (await bottle.getAttribute("aria-label"))!.match(/(\d{4}|NV), /)![1];
      if (year !== "NV") await expect(card).toContainText(year);
      await page.waitForTimeout(400);
      const box = await card.boundingBox();
      const viewport = page.viewportSize()!;
      // max-h 85dvh: the card never runs past the bottom of the screen.
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
      expect(box!.height).toBeLessThanOrEqual(viewport.height * 0.86);
      // Tapping the dark area above the card closes it.
      await page.touchscreen.tap(viewport.width / 2, 20);
      await expect(card).toBeHidden();
    });

    test("the bottle card closes with its ×, and delete waits in the edit form", async ({ page }) => {
      const words = lang === "he"
        ? { close: "סגירה", edit: "עריכה", del: "מחיקת הבקבוק", ask: "למחוק את הבקבוק?", cancel: "ביטול" }
        : { close: "Close", edit: "Edit", del: "Delete bottle", ask: "Delete this bottle?", cancel: "Cancel" };
      await signIn(page, lang, "friend");
      await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
      const card = page.getByRole("dialog");
      // The details view has no delete button: one stray tap can't reach it (decision 3א).
      await expect(card.getByRole("button", { name: words.edit, exact: true })).toBeVisible();
      await expect(card.getByRole("button", { name: words.del })).toHaveCount(0);
      // In the edit form it is there, and it asks before deleting anything (7א).
      await card.getByRole("button", { name: words.edit, exact: true }).tap();
      await card.getByRole("button", { name: words.del }).tap();
      await expect(card).toContainText(words.ask);
      await card.getByRole("button", { name: words.cancel }).last().tap();
      await expect(card.getByRole("button", { name: words.del })).toBeVisible();
      await card.getByRole("button", { name: words.cancel }).first().tap();
      // Back in the details view, the × closes the card.
      await card.getByRole("button", { name: words.close, exact: true }).tap();
      await expect(card).toBeHidden();
    });
  });
}

test("pulling the card down claims the gesture from the first move, and a long pull closes it", async ({ page }) => {
  await signIn(page, "he", "friend");
  await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
  const card = page.getByRole("dialog");
  await expect(card).toBeVisible();
  await page.waitForTimeout(400);
  // Touch events made in the page: Playwright cannot drive iOS's own scroll,
  // but it can check our side of the deal. A slow pull on iPhone turned into
  // a scroll because the first small moves were not claimed (PR 290).
  const result = await card.evaluate(async (panel) => {
    // Desktop WebKit cannot construct a Touch: a plain event with the same fields.
    const fire = (type: string, y: number) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      const touch = { identifier: 1, target: panel, clientX: 150, clientY: y };
      Object.defineProperty(e, "touches", { value: type === "touchend" ? [] : [touch] });
      Object.defineProperty(e, "changedTouches", { value: [touch] });
      panel.dispatchEvent(e);
      return e.defaultPrevented;
    };
    fire("touchstart", 300);
    const firstMoveClaimed = fire("touchmove", 304);
    for (let y = 310; y <= 600; y += 20) fire("touchmove", y);
    fire("touchend", 600);
    return { firstMoveClaimed };
  });
  expect(result.firstMoveClaimed, "the first small move must be claimed, or iPhone turns the pull into a scroll").toBe(true);
  await expect(card).toBeHidden();
});

// Where a sheet's panel is drawn, frame by frame, from the next touch on:
// the panel is the open dialog's first child (More) or the dialog itself (a bottle's card).
async function watchPanel(page: import("@playwright/test").Page) {
  await page.evaluate(() => {
    const w = window as unknown as { frames: { top: number; t: number; seen: boolean }[] };
    w.frames = [];
    document.addEventListener("touchstart", () => {
      const t0 = performance.now();
      const tick = () => {
        const d = [...document.querySelectorAll("dialog")].find((x) => x.open)?.firstElementChild ?? document.querySelector('[role="dialog"]');
        w.frames.push({ top: d ? d.getBoundingClientRect().top : NaN, t: performance.now() - t0, seen: !!d });
        if (performance.now() - t0 < 1500) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { capture: true, once: true });
  });
}
const framesOf = (page: import("@playwright/test").Page) =>
  page.evaluate(() => (window as unknown as { frames: { top: number; t: number; seen: boolean }[] }).frames);

test("a bottle's card rises gradually, like More", async ({ page }) => {
  await signIn(page, "he", "friend");
  await watchPanel(page);
  await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
  await page.waitForTimeout(1700);
  const frames = (await framesOf(page)).filter((f) => f.seen);
  expect(frames.length).toBeGreaterThan(3);
  const final = frames.at(-1)!.top;
  // From its first frame on screen (the card waits for its data first).
  const t0 = frames[0].t;
  const arrived = frames.find((f) => f.top <= final + 2)!;
  expect(arrived.t - t0, "the card is still rising 300ms after it appears").toBeGreaterThan(300);
});

for (const which of ["card", "more"] as const) {
  test(`a tap above the ${which === "card" ? "bottle's card" : "More sheet"} slides it down, not away at once`, async ({ page }) => {
    await signIn(page, "en", "friend");
    if (which === "card") await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
    else await page.locator('nav button[aria-haspopup="dialog"]').tap();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(800);
    // The browser's own transition events, not sampled frames: a slow CI machine
    // skips frames and once "saw" no movement at all (flaky), but these always fire.
    await page.evaluate(() => {
      const w = window as unknown as { slide: { ms?: number; down?: boolean } };
      w.slide = {};
      document.addEventListener("transitionrun", (e) => {
        if (e.propertyName !== "transform" || w.slide.ms !== undefined) return;
        const panel = e.target as HTMLElement;
        w.slide.ms = parseFloat(getComputedStyle(panel).transitionDuration) * 1000;
        w.slide.down = /translateY\((?!0px)\d/.test(panel.style.transform);
      }, true);
    });
    await page.touchscreen.tap(page.viewportSize()!.width / 2, 15);
    await expect(sheet).toBeHidden();
    const slide = await page.evaluate(() => (window as unknown as { slide: { ms?: number; down?: boolean } }).slide);
    expect(slide.ms, "the sheet slides (a transform transition runs)").toBeDefined();
    expect(slide.down, "downwards").toBe(true);
    expect(slide.ms!, "it takes a moment to go").toBeGreaterThan(150);
    // "More" stays on the page: opened again, it comes back up to its place, backdrop and all.
    if (which === "more") {
      await page.locator('nav button[aria-haspopup="dialog"]').tap();
      await expect(sheet).toBeVisible();
      await page.waitForTimeout(800);
      const box = (await sheet.locator("> div").first().boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
      expect(await sheet.evaluate((d) => d.classList.contains("sheet-closing"))).toBe(false);
    }
  });
}

test("the screen dims only when the card starts rising, not while it loads", async ({ page }) => {
  await signIn(page, "he", "friend");
  // A slow network: the card waits for its data.
  await page.route("**/rest/v1/rpc/bottle_card*", async (route) => {
    await new Promise((r) => setTimeout(r, 500));
    await route.continue();
  });
  await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
  await page.waitForTimeout(250);
  // Still loading: no card yet, and the page under it is not dimmed.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const dim = await page.locator(".page-dim").count();
  expect(dim, "nothing dims the screen before the card rises").toBe(0);
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("a bottle's card rises solid, and the screen is dim before it arrives", async ({ page }) => {
  await signIn(page, "he", "friend");
  // Every frame: how see-through the card is (its own opacity times its
  // parents'), how dark the backdrop is, and where the card is. The backdrop
  // faded its whole layer, so the card rose half see-through (user's video).
  await page.evaluate(() => {
    const w = window as unknown as { seen: { opacity: number; dim: number; top: number; t: number }[] };
    w.seen = [];
    document.addEventListener("touchstart", () => {
      const t0 = performance.now();
      const tick = () => {
        const card = document.querySelector<HTMLElement>('[role="dialog"]');
        if (card) {
          let opacity = 1;
          for (let el: HTMLElement | null = card; el; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity);
          // The dimming (.page-dim): half black, faded in by opacity.
          const layer = document.querySelector<HTMLElement>(".page-dim");
          w.seen.push({ opacity, dim: layer ? Number(getComputedStyle(layer).opacity) / 2 : 0, top: card.getBoundingClientRect().top, t: performance.now() - t0 });
        }
        if (performance.now() - t0 < 1700) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { capture: true, once: true });
  });
  await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
  await page.waitForTimeout(1900);
  const seen = await page.evaluate(() => (window as unknown as { seen: { opacity: number; dim: number; top: number; t: number }[] }).seen);
  expect(seen.length).toBeGreaterThan(3);
  for (const f of seen) expect(f.opacity, "the card is never see-through").toBe(1);
  const final = seen.at(-1)!.top;
  const arrived = seen.find((f) => f.top <= final + 2)!;
  expect(arrived.dim, "the screen is fully dim by the time the card arrives").toBeGreaterThan(0.49);
});

// Safari on iOS 26 paints the status bar in the colour of a fixed layer that
// touches the top of the screen: the bar turned solid burgundy, then solid
// dark, once a card was up (user's videos). No fixed layer of the card may
// reach the top (Safari ignores one 12px or more below it).
test("no fixed layer of an open card reaches the top of the screen", async ({ page }) => {
  await signIn(page, "en", "friend");
  await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
  const card = page.getByRole("dialog");
  await expect(card).toBeVisible();
  await page.waitForTimeout(800);
  const atTop = await card.evaluate((el) => {
    const out: string[] = [];
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      const top = p.getBoundingClientRect().top;
      if (s.position === "fixed" && top < 12) out.push(`${p.className}: top ${top}`);
    }
    return out;
  });
  expect(atTop).toEqual([]);
});

// iPhone Safari shows the page, blurred, under its status bar, but paints the
// bar one solid colour when a fixed layer reaches the top (user's screenshots
// and video). So the dimming is part of the page: not fixed, covering the
// screen wherever it is scrolled, half black; nothing fixed is at the top.
test("the dimming behind a card is part of the page and covers the screen", async ({ page }) => {
  await signIn(page, "en", "friend");
  await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.waitForTimeout(800);
  const dim = () =>
    page.evaluate(() => {
      const el = document.querySelector<HTMLElement>(".page-dim");
      if (!el) return null;
      let fixed = false;
      for (let p: HTMLElement | null = el; p; p = p.parentElement) if (getComputedStyle(p).position === "fixed") fixed = true;
      // What Safari looks at: the element 4px below the top, mid-screen, and the fixed layer it belongs to.
      let atTop: Element | null = document.elementFromPoint(window.innerWidth / 2, 4);
      while (atTop && getComputedStyle(atTop).position !== "fixed") atTop = atTop.parentElement;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return { fixed, covers: r.top <= 0 && r.bottom >= window.innerHeight - 0.5, colour: s.backgroundColor, opacity: s.opacity, fixedAtTop: atTop?.className ?? null, longer: document.documentElement.scrollHeight };
    });
  const open = (await dim())!;
  expect(open).toMatchObject({ fixed: false, covers: true, colour: "rgba(0, 0, 0, 0.5)", opacity: "1", fixedAtTop: null });
  // Scrolled, it still covers the screen, and never makes the page longer.
  await page.evaluate(() => window.scrollTo(0, 300));
  await page.waitForTimeout(100);
  expect((await dim())!.covers).toBe(true);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(100);
  const end = (await dim())!;
  expect(end.covers).toBe(true);
  expect(end.longer).toBe(open.longer);
  // And it goes with the card.
  await page.mouse.click(page.viewportSize()!.width / 2, 60);
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await dim()).toBeNull();
});

// The "More" sheet is a <dialog>: its backdrop is a fixed layer too, and the
// status bar turned solid under it (user's screenshot). Its backdrop starts
// below the top and has no colour; the page dims instead. (WebKit reports 0 for
// a ::backdrop's top whatever it is, so the test taps instead: a tap in the gap
// misses the backdrop and does not close the sheet.)
test("the More sheet's backdrop keeps off the top, and the page dims behind it", async ({ page }) => {
  await signIn(page, "en");
  await page.locator('nav button[aria-haspopup="dialog"]').tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page.waitForTimeout(800);
  const strip = () =>
    page.evaluate(() => {
      const el = document.querySelector<HTMLElement>(".page-dim");
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { covers: r.top <= 0 && r.bottom >= window.innerHeight - 0.5, fixed: getComputedStyle(el).position === "fixed", opacity: getComputedStyle(el).opacity };
    });
  expect(await strip()).toEqual({ covers: true, fixed: false, opacity: "1" });
  await page.mouse.click(page.viewportSize()!.width / 2, 6);
  await page.waitForTimeout(500);
  await expect(dialog).toBeVisible();
  // Just below the gap is the backdrop: a tap there closes the sheet.
  await page.mouse.click(page.viewportSize()!.width / 2, 24);
  await expect(dialog).toBeHidden();
  expect(await strip()).toBeNull();
});

// Android paints its status bar in the theme colour: it stayed bright burgundy
// above the dimmed screen (user's screenshots). While a sheet is open the theme
// colour is the dimmed one, and it comes back when the sheet closes.
// The same in the dark look: body's colour (the status bar's tint on iPhone)
// is the dimmed one while a sheet is open, More included (theme.spec.ts: light).
test("the page's colour dims with a sheet, for the iPhone status bar", async ({ page }) => {
  await signIn(page, "en", "friend");
  const color = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await color()).toBe("rgb(42, 11, 18)");
  await page.locator('nav button[aria-haspopup="dialog"]').tap();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await color()).toBe("rgb(21, 6, 9)");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect.poll(color).toBe("rgb(42, 11, 18)");
});

test("the theme colour dims while a sheet is open, and comes back after", async ({ page }) => {
  await signIn(page, "en", "friend");
  const theme = () => page.evaluate(() => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content);
  expect(await theme()).toBe("#2a0b12");
  await page.getByRole("button", { name: /(\d{4}|NV), / }).first().tap();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await theme()).toBe("#150609");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await theme()).toBe("#2a0b12");
  await page.locator('nav button[aria-haspopup="dialog"]').tap();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await theme()).toBe("#150609");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await theme()).toBe("#2a0b12");
});
