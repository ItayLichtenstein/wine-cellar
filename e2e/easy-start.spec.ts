import { expect, test, type Page } from "@playwright/test";
import { expectNoSidewaysScroll } from "./helpers";

const HOST = "http://localhost:3000";

/** A brand-new user, on the first screen after signing in (no "guide seen" cookie). */
async function arrive(page: Page, lang: "he" | "en" = "he") {
  await page.context().addCookies([{ name: "lang", value: lang, url: HOST }]);
  await page.goto("/dev-login?as=new");
  await expect(page).toHaveURL(/guide\?first=1/);
}

/** The field on screen: Next.js keeps the pages left behind in the document, hidden. */
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true }).filter({ visible: true });

/** Typed before the page is running, text is not noticed: type again until it holds. */
async function fill(page: Page, label: string, text: string) {
  await expect(async () => {
    await field(page, label).fill(text, { timeout: 1000 });
    await expect(field(page, label)).toHaveValue(text, { timeout: 500 });
  }).toPass();
}

test("a first bottle needs no fridge, and is seen on the home page", async ({ page }) => {
  await arrive(page);
  await page.getByRole("link", { name: /מתחילים מבקבוק אחד/ }).click();
  await expect(page).toHaveURL(/bottles\/first/);
  await page.waitForLoadState("networkidle");
  await fill(page, "יקב", "Test Winery");
  await fill(page, "שם היין", "Test Wine");
  await fill(page, "בציר", "2021");
  await page.getByText("בקרוב", { exact: true }).click();
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: "שמירת הבקבוק" }).click();

  await expect(page.getByRole("heading", { name: /הבקבוקים שלי/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /רוצים לראות אותם כמו במקרר/ })).toBeVisible();
  // The bottle first, then the question about their name.
  const top = async (l: ReturnType<Page["locator"]>) => (await l.boundingBox())!.y;
  expect(await top(page.getByRole("heading", { name: /הבקבוקים שלי/ }))).toBeLessThan(await top(page.getByLabel("איך לקרוא לך?")));
  await expectNoSidewaysScroll(page);

  await expect(page.getByText(`לפתוח עד ${new Date().getFullYear() + 1}`)).toBeVisible(); // said in words, no color key

  // Its card opens, and does not offer to move it: there is no fridge to move it to.
  await page.getByRole("button", { name: /Test Winery/ }).click();
  const card = page.getByRole("dialog").filter({ hasText: "Test Wine" });
  await expect(card).toBeVisible();
  await expect(card.getByText("מוכן לשתייה, אפשר לחכות שנה")).toBeVisible();
  await expect(card.getByRole("button", { name: /הזזה/ })).toHaveCount(0);
});

test("the home screen hint comes with the first bottle, once", async ({ page, context }) => {
  await arrive(page);
  await page.waitForLoadState("networkidle");
  await page.getByRole("navigation").last().getByRole("link", { name: "המקרר" }).click();
  await expect(page.getByRole("heading", { name: "איך מתחילים?" })).toBeVisible();
  const hint = page.getByRole("region", { name: "מומלץ! שמרו את האפליקציה במסך הבית" });
  await expect(hint).toHaveCount(0);

  await page.goto("/bottles/first");
  await page.waitForLoadState("networkidle");
  await fill(page, "יקב", "Test Winery");
  await fill(page, "שם היין", "Test Wine");
  await page.getByRole("button", { name: "שמירת הבקבוק" }).click();
  await expect(hint).toBeVisible();
  await page.reload();
  await expect(hint).toBeVisible(); // still the same visit
  await hint.getByRole("button").click();
  await expect(hint).toHaveCount(0);

  const next = await context.newPage(); // a new visit
  await next.goto("/");
  await expect(next.getByRole("heading", { name: /הבקבוקים שלי/ })).toBeVisible();
  await expect(next.getByRole("region", { name: "מומלץ! שמרו את האפליקציה במסך הבית" })).toHaveCount(0);
});

test("no time now: a reminder for the user's own calendar", async ({ page }) => {
  await arrive(page);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "אין לי זמן עכשיו" }).click();
  await page.setViewportSize({ width: 375, height: 600 }); // a small phone, with Safari's bars
  await page.getByRole("button", { name: "בסוף השבוע" }).click();
  // The next step comes into view by itself, above the bottom bar.
  await expect(async () => {
    const link = (await page.getByRole("link", { name: "ליומן אחר" }).boundingBox())!;
    expect(link.y + link.height).toBeLessThan((await page.locator(".app-nav").boundingBox())!.y);
  }).toPass({ timeout: 3000 });
  const google = await page.getByRole("link", { name: "ליומן Google" }).getAttribute("href");
  expect(google).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/render\?.*dates=\d{8}T\d{6}Z%2F\d{8}T\d{6}Z/);
  await expectNoSidewaysScroll(page);

  const file = (await page.getByRole("link", { name: "ליומן אחר" }).getAttribute("href"))!;
  const res = await page.request.get(file);
  expect(res.headers()["content-type"]).toContain("text/calendar");
  expect(await res.text()).toContain("BEGIN:VALARM");
  expect((await page.request.get("/api/reminder?at=20200101T000000Z")).status()).toBe(400);
});

for (const [lang, peek, start] of [["he", "הצצה למרתף לדוגמה", "פתיחת מרתף משלי"], ["en", "Take a look at a sample cellar", "Open my own cellar"]] as const) {
  test(`the sample cellar opens without signing in (${lang})`, async ({ page }) => {
    await page.context().addCookies([{ name: "lang", value: lang, url: HOST }]);
    await page.goto("/login");
    await expectNoSidewaysScroll(page);
    // Privacy and terms side by side, also on the narrowest phone (one had dropped a line, with a stray dot).
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 700 });
      const [privacy, terms] = await Promise.all([page.locator("[data-legal] a").first().boundingBox(), page.locator("[data-legal] a").last().boundingBox()]);
      expect(terms!.y).toBe(privacy!.y);
      for (const row of await page.locator('a[href="/demo"] li > div').all()) expect(await row.evaluate((e) => e.scrollWidth - e.clientWidth), "all bottles of the picture on their shelf").toBe(0);
      await expectNoSidewaysScroll(page);
    }
    // The way in stays on the first screen, above the peek.
    await expect(page.getByRole("button", { name: /Google/ })).toBeInViewport();
    await page.getByRole("link", { name: peek }).click();
    await expect(page).toHaveURL(/\/demo$/);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Tignanello 2003/ }).first().click();
    await expect(page.getByRole("dialog")).toContainText("Antinori");
    await page.keyboard.press("Escape");
    await expectNoSidewaysScroll(page);
    if (lang === "en") expect(await page.locator("body").innerText()).not.toMatch(/[א-ת]/);
    // Two ways out: back to where they came from, or on to a cellar of their own.
    await page.getByRole("link", { name: lang === "he" ? "חזרה" : "Back", exact: true }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/demo");
    await page.getByRole("link", { name: start }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
}

test("a bottle added before the fridge goes in with one button, which waits for a fridge", async ({ page }) => {
  await arrive(page);
  await page.goto("/bottles/first");
  await page.waitForLoadState("networkidle");
  await fill(page, "יקב", "Test Winery With A Long Name");
  await fill(page, "שם היין", "Test Wine Reserve");
  await page.context().clearCookies({ name: "guide-seen" }); // left the first page before it was running
  await page.getByRole("button", { name: "שמירת הבקבוק" }).click();
  await expect(page.getByRole("heading", { name: /הבקבוקים שלי/ })).toBeVisible();
  const put = page.getByRole("button", { name: /^הכנס למקרר/ });
  await expect(put).toHaveCount(0);

  await page.goto("/fridges/new");
  await page.waitForLoadState("networkidle");
  await page.locator("form:visible", { has: page.locator("fieldset") }).locator("button[type=submit]").click();
  await expect(page).toHaveURL(/\?fridge=/);
  const waiting = page.getByRole("heading", { name: "מחוץ למקרר (1)" });
  await expect(waiting).toBeVisible();
  // The waiting bottle comes before the empty fridge.
  expect((await waiting.boundingBox())!.y).toBeLessThan((await page.locator("button[data-zone]").first().boundingBox())!.y);
  await expectNoSidewaysScroll(page);

  await expect(put).toBeInViewport({ ratio: 1 }); // seen without scrolling, above the bottom bar
  // The name waits below the fridge.
  expect((await page.getByLabel("איך לקרוא לך?").boundingBox())!.y).toBeGreaterThan((await page.locator("button[data-zone]").last().boundingBox())!.y);
  const picking = page.getByRole("status").filter({ hasText: "בחרו מקום במקרר" });
  await put.click();
  await expect(picking).toBeVisible();
  // Off to another page in the middle: the way back is to the usual page, not to a half-done move.
  await page.locator(".app-nav a[href='/bottles']").first().click();
  await expect(page).toHaveURL(/\/bottles$/);
  await page.locator(".app-nav a[href='/']").first().click();
  await expect(put).toBeVisible();
  await expect(picking).toHaveCount(0);
  await put.click();
  await expect(picking).toBeVisible();
  const place = page.locator("button[data-zone]:not([data-bottle])").first();
  await expect(place).toBeInViewport();
  await place.click();
  await expect(page.locator("button[data-bottle]")).toHaveCount(1);
  await expect(page.getByLabel("איך לקרוא לך?")).toBeVisible();
  await expect(put).toHaveCount(0);
});

// Next.js keeps a left page's state, so a form left as "saving…" came back stuck, with the last bottle in it.
test("a second bottle can be added in the same visit", async ({ page }) => {
  await arrive(page);
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: /מתחילים מבקבוק אחד/ }).click();
  for (const n of [1, 2]) {
    await expect(field(page, "יקב")).toHaveValue("");
    await fill(page, "יקב", `Winery ${n}`);
    await fill(page, "שם היין", `Wine ${n}`);
    await page.getByRole("button", { name: "שמירת הבקבוק" }).click();
    await expect(page.getByRole("heading", { name: `הבקבוקים שלי (${n})` })).toBeVisible();
    if (n === 1) await page.getByRole("link", { name: "+ עוד בקבוק" }).click();
  }
  // The full form has the same guard: saved once, then empty.
  for (const n of [3, 4]) {
    await page.getByRole("link", { name: "+ עוד בקבוק" }).click();
    await page.getByRole("link", { name: "לטופס המלא" }).click();
    await expect(page).toHaveURL(/bottles\/new/);
    await expect(field(page, "יקב")).toHaveValue("");
    await fill(page, "יקב", `Winery ${n}`);
    await fill(page, "שם היין", `Wine ${n}`);
    await page.getByRole("button", { name: "שמירת בקבוק מחוץ למקרר" }).click();
    if (n === 3) {
      // Once: what a connected AI adds.
      await expect(page.getByRole("heading", { name: /נשמר/ })).toBeVisible();
      await page.getByRole("link", { name: "חזרה למקרר" }).click();
    }
    await expect(page.getByRole("heading", { name: `הבקבוקים שלי (${n})` })).toBeVisible();
  }
});

test("very large text (200%) does not break the first screens", async ({ page }) => {
  const enlarge = async (path: string) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.addStyleTag({ content: "html { font-size: 32px !important; }" });
    await page.waitForTimeout(200);
    await expectNoSidewaysScroll(page);
  };
  await enlarge("/login");
  await enlarge("/demo");
  await arrive(page);
  await page.waitForLoadState("networkidle");
  for (const path of ["/guide?first=1", "/bottles/first", "/", "/fridges/new"]) await enlarge(path);
  // The whole bottom bar is on the screen, each label in its own column.
  const tabs = page.getByRole("navigation", { name: "ניווט ראשי" }).locator("ul").first().locator("li");
  for (const tab of await tabs.filter({ visible: true }).all()) {
    await expect(tab).toBeInViewport({ ratio: 1 });
    expect(await tab.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
});

test("a fridge edited twice in one visit opens as it was saved, and the full form then offers the fridge", async ({ page }) => {
  await arrive(page);
  await page.waitForLoadState("networkidle");
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" }); // the dev badge sits over "More"
  // The full form, saved once while there is no fridge.
  await page.getByRole("link", { name: /מתחילים מבקבוק אחד/ }).click();
  await page.getByRole("link", { name: "לטופס המלא" }).click();
  await expect(page).toHaveURL(/bottles\/new/);
  await fill(page, "יקב", "Winery");
  await fill(page, "שם היין", "Wine");
  await page.getByRole("button", { name: "שמירת בקבוק מחוץ למקרר" }).click();
  await page.getByRole("link", { name: "חזרה למקרר" }).click();
  await page.getByRole("link", { name: /רוצים לראות אותם כמו במקרר/ }).click();
  await page.getByRole("button", { name: "שמירת המקרר" }).click();
  await expect(page).toHaveURL(/\?fridge=/);

  await page.getByRole("link", { name: "+ הוספת בקבוקים" }).click();
  await expect(page.getByRole("radio", { name: "במקרר", exact: true }).filter({ visible: true })).toBeChecked();

  const nameBox = page.locator("form input[maxlength]").filter({ visible: true }).first();
  for (const name of ["First name", "Second name"]) {
    await page.getByRole("button", { name: "עוד", exact: true }).click();
    await page.locator('a[href="/fridges"]').filter({ visible: true }).click();
    await page.locator('a[href$="/edit"]').filter({ visible: true }).click();
    await expect(page).toHaveURL(/edit/);
    if (name === "Second name") await expect(nameBox).toHaveValue("First name");
    await nameBox.fill(name);
    await page.locator("form button[type=submit]").filter({ visible: true }).click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }
});

test("each way to start leads back to the ways to start", async ({ page }) => {
  await arrive(page);
  for (const way of [/מתחילים מבקבוק אחד/, /מגדירים את המקרר/, /נותנים ל־AI/]) {
    await page.getByRole("link", { name: way }).filter({ visible: true }).click();
    await page.getByRole("link", { name: "חזרה", exact: true }).filter({ visible: true }).click();
    await expect(page.getByRole("heading", { name: "ברוכים הבאים למרתף" }).filter({ visible: true })).toBeVisible();
  }
  await page.goto("/bottles/first"); // from anywhere else: up to the fridge, as always
  await expect(page.getByRole("link", { name: "חזרה", exact: true }).filter({ visible: true })).toHaveCount(0);
});

test("a very long name breaks, and the page stays as wide as the phone", async ({ page }) => {
  await arrive(page);
  await page.goto("/bottles/first");
  await page.waitForLoadState("networkidle");
  await fill(page, "יקב", "Weingutsverwaltungsgesellschaftshaus");
  await fill(page, "שם היין", "Trockenbeerenauslesespezialabfuellung");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole("button", { name: "שמירת הבקבוק" }).click();
  await expect(page.getByRole("heading", { name: /הבקבוקים שלי/ })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.getByRole("button", { name: /Weingutsverwaltung/ }).click();
  const name = page.getByRole("dialog").getByRole("heading").first();
  await expect(name).toBeVisible();
  expect(await name.evaluate((e) => e.scrollWidth - e.clientWidth), "the whole name on its card").toBe(0);
});
