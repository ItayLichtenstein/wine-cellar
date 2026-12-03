import { expect, type Page } from "@playwright/test";

/**
 * Signs in as a local test user (supabase/seed.sql) in the given language.
 * "friend" has the same small fridge with bottles everywhere (the seed);
 * "dev" has the big imported cellar only on a developer's computer.
 */
export async function signIn(page: Page, lang: "he" | "en" = "he", as: "dev" | "new" | "friend" = "dev") {
  // "guide-seen": a fresh test user (as in CI) is sent to the guide first.
  await page.context().addCookies([
    { name: "lang", value: lang, url: "http://localhost:3000" },
    { name: "guide-seen", value: "1", url: "http://localhost:3000" },
  ]);
  // The Next.js dev badge (dev server only) sits over the bottom corner, where
  // "More" is in Hebrew, and swallows the tap. The real site has no badge.
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { display: none !important; }";
      document.head.append(style);
    });
  });
  await page.goto(as === "dev" ? "/dev-login" : `/dev-login?as=${as}`);
  await expect(page.getByRole("navigation").last()).toBeVisible();
}

/** Fails when the page is wider than the phone's screen (a sideways scroll). */
export async function expectNoSidewaysScroll(page: Page) {
  const { scroll, view } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: window.innerWidth }));
  expect(scroll, "the page is wider than the screen").toBeLessThanOrEqual(view);
}
