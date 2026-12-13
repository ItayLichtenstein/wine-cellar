/**
 * iPhone-size screenshot of the demo cellar's home screen (light or dark),
 * against the local dev server (npm run dev) after build.ts ran.
 *
 *   node scripts/demo-cellar/screenshot.mjs he light out.png   # Hebrew, light
 *   node scripts/demo-cellar/screenshot.mjs en dark out.png    # English, dark (run build.ts --en first)
 *
 * 375 points wide at 3× (1125 px), 1000 points tall so the whole fridge fits.
 * The "connect an AI" invitation is set as already closed, like for a user
 * who closed it, so the fridge stays in view.
 */
import { webkit } from "playwright";

const [lang = "he", scheme = "light", out = `demo-cellar-${lang}-${scheme}.png`] = process.argv.slice(2);
const base = "http://localhost:3000";

const browser = await webkit.launch();
const context = await browser.newContext({
  viewport: { width: 375, height: 1000 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  colorScheme: scheme === "dark" ? "dark" : "light",
});
await context.addCookies([{ name: "lang", value: lang, url: base }]);
const page = await context.newPage();
await page.addInitScript(() => {
  localStorage.setItem("ai-card-dismissed", "1");
  localStorage.setItem("ai-card-explained", "1");
});
await page.goto(`${base}/dev-login?as=demo`);
await page.waitForLoadState("networkidle");
await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }); // the dev-mode badge
await page.waitForTimeout(2500); // label photos fade in
await page.screenshot({ path: out });
await browser.close();
console.log(`Saved ${out}`);
