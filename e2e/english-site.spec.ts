import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll, signIn } from "./helpers";

// The English-only address (src/lib/site.ts, ADR 0021): same code, other host.
const EN = "http://en.localhost:3000";
const HEBREW = /[֐-׿]/;

test.describe("the English address", () => {
  test.beforeEach(async ({ page }) => {
    // A Hebrew cookie must not matter here.
    await page.context().addCookies([
      { name: "lang", value: "he", url: EN },
      { name: "guide-seen", value: "1", url: EN },
    ]);
  });

  test("login page is English, left to right, also the page shell", async ({ page }) => {
    await page.goto(`${EN}/login`);
    await expect(page.getByRole("heading", { name: "Wine Cellar" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    expect(await page.locator("body").innerText()).not.toMatch(HEBREW);
    expect(await page.title()).not.toMatch(HEBREW);
  });

  test("a shared link shows the picture in its own language", async ({ request }) => {
    for (const [host, lang] of [[EN, "en"], ["http://localhost:3000", "he"]]) {
      // As a link preview bot: no cookies, and only the first HTML.
      const html = await (await request.get(`${host}/login`, { headers: { "user-agent": "facebookexternalhit/1.1", cookie: "" } })).text();
      const picture = html.match(/property="og:image" content="([^"]+)"/)?.[1] ?? "";
      expect(picture).toContain(`/opengraph-image-fridge-${lang}.jpg`);
      const file = await request.get(`${host}/opengraph-image-fridge-${lang}.jpg`);
      expect(file.headers()["content-type"]).toBe("image/jpeg");
    }
  });

  test("someone who starts with one bottle is still asked for a currency", async ({ page }) => {
    await page.goto(`${EN}/dev-login?as=new`);
    await page.goto(`${EN}/bottles/first`);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Winery", { exact: true }).fill("Test Winery");
    await page.getByLabel("Wine name", { exact: true }).fill("Test Wine");
    await page.getByRole("button", { name: "Save the bottle" }).click();
    await expect(page.getByRole("heading", { name: /My bottles/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "€ EUR" })).toBeVisible();
  });

  test("a new user picks a currency with the name, and prices are in it everywhere", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(`${EN}/dev-login?as=new`);
    const name = page.getByRole("textbox", { name: "What should we call you?" });
    // Typed before the page is running, the name is not noticed and Save stays off: type again.
    await expect(async () => {
      await name.fill("");
      await name.fill("Emma");
      await expect(page.getByRole("button", { name: "Save" }).first()).toBeEnabled({ timeout: 1000 });
    }).toPass();
    await page.getByRole("button", { name: "€ EUR" }).click();
    await page.getByRole("button", { name: "Save" }).first().click();
    await expect(page.getByText("Hi Emma")).toBeVisible();
    await expect(page.getByRole("group", { name: "Currency" })).toHaveCount(0);

    await page.goto(`${EN}/bottles/new`);
    await expect(page.getByText("Price per bottle (€, optional)")).toBeVisible();
    await page.goto(`${EN}/settings`);
    await expect(page.getByRole("button", { name: "€ EUR" })).toHaveAttribute("aria-pressed", "true");
    // Changed in settings, to one from the longer list.
    await page.getByRole("button", { name: "Other" }).click();
    const list = page.getByRole("dialog", { name: "More currencies" });
    await expect(list).toBeVisible();
    await expectNoSidewaysScroll(page);
    await list.getByRole("button", { name: /Swiss Franc/ }).click();
    await expect(list).toBeHidden();
    await expect(page.getByRole("button", { name: "CHF" })).toBeEnabled();
    // Saved, and the page's own refresh is over (it would cut the next navigation).
    await page.waitForLoadState("networkidle");
    await page.reload();
    await expect(page.getByRole("button", { name: "Other" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "CHF" })).toHaveAttribute("aria-pressed", "true");
    await page.goto(`${EN}/bottles/new`);
    await expect(page.getByText("Price per bottle (CHF, optional)")).toBeVisible();
    expect(await page.locator("body").innerText()).not.toContain("₪");
  });

  test("the fridge form lists brands sold abroad, and a model that is not listed can be typed", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(`${EN}/dev-login?as=new`);
    await page.goto(`${EN}/fridges/new`);
    const brand = page.getByLabel("Brand (optional)");
    // Chosen before the page is running, the choice is not noticed: choose again.
    await expect(async () => {
      await brand.selectOption("");
      await brand.selectOption("Liebherr");
      await expect(page.getByLabel("How many bottles?")).toBeVisible({ timeout: 1000 });
    }).toPass();
    await page.getByLabel("How many bottles?").selectOption("34");
    await expect(page.getByText("Model UWTes 1672")).toBeVisible();
    await page.getByLabel("How many bottles?").selectOption({ label: "Another model" });
    await expect(page.getByLabel("Model (optional)")).toHaveValue("");
    await expect(page.getByLabel("Model (optional)")).toBeVisible();
    await brand.selectOption("EuroCave");
    await page.getByLabel("How many bottles?").selectOption("141");
    await expect(page.getByText("Model La Première M")).toBeVisible();
    await expectNoSidewaysScroll(page);
    // A sentence runs on here, it does not break after each comma as in Hebrew.
    await page.goto(`${EN}/install`);
    await expect(page.locator("header p > span").first()).toHaveCSS("display", "inline");
    await page.goto(`${EN}/privacy`);
    await expect(page.getByRole("heading", { name: "If you live in the EU or the UK" })).toBeVisible();
    await expect(page.getByText("A cookie that remembers you've seen the guide")).toBeVisible();
    await expect(page.getByText("remember your language")).toHaveCount(0); // no choice of language here
    for (const text of [/legitimate interest/, /How long:/, /Your rights:/, /Complaints:/, /Frankfurt, Germany/]) {
      await expect(page.getByText(text).first()).toBeVisible();
    }
  });

  test("a cellar from the Hebrew site keeps its shekels here", async ({ page }) => {
    await page.goto(`${EN}/dev-login?as=friend`);
    await page.goto(`${EN}/bottles/new`);
    await expect(page.getByText("Price per bottle (₪, optional)")).toBeVisible();
  });

  test("a new user sees no Hebrew on any page, no language picker and no kosher field", async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto(`${EN}/dev-login?as=new`);
    await expect(page.getByRole("navigation").last()).toBeVisible();
    for (const path of ["/", "/guide", "/guide?first=1", "/fridges/new", "/bottles", "/bottles/new", "/wishlist", "/history", "/stats", "/friends", "/sharing", "/ai", "/import", "/settings", "/privacy", "/terms", "/demo", "/bottles/first"]) {
      await page.goto(`${EN}${path}`);
      await expect(page.locator("main").last()).toBeVisible();
      await page.waitForTimeout(400);
      const text = (await page.locator("body").innerText());
      expect.soft(text.split("\n").filter((l) => HEBREW.test(l)), path).toEqual([]);
      expect.soft(text, path).not.toMatch(/kosher/i);
      await expectNoSidewaysScroll(page);
    }
    await page.goto(`${EN}/settings`);
    await expect(page.getByRole("heading", { name: "Language" })).toHaveCount(0);
  });
});

test("the AI page in English: a pasted suggestion and the copied request have no Hebrew", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (s: string) => void (window.name = s) } });
  });
  await signIn(page, "en", "new"); // English picked on the Hebrew address
  await page.goto("/ai");
  const byHand = page.locator("details").filter({ hasText: "Without connecting" }).filter({ visible: true });
  await byHand.locator("summary").click();
  await byHand.getByRole("radio", { name: "What to drink tonight" }).click(); // the request that says which language to answer in
  await byHand.getByRole("button", { name: "Copy the request" }).click();
  const request = await page.evaluate(() => window.name);
  expect(request).toContain("English");
  expect(request).not.toMatch(HEBREW);

  await byHand.getByRole("radio", { name: "Identify bottles from a photo" }).click();
  const winery = `Test ${Date.now()}`; // drafts of an earlier run may still wait here
  await byHand.getByRole("textbox").last().fill(
    JSON.stringify({ bottles: [{ winery, name: "Places", year: 2020, type: "red", quantity: 2, places: [{ shelf: 1, slot: 1 }, { shelf: 1, slot: 2 }] }] }),
  );
  await byHand.getByRole("button", { name: "Create drafts" }).click();
  const draft = page.getByRole("listitem").filter({ hasText: winery }).filter({ visible: true });
  await expect(draft).toContainText("Shelf 1 (places 1, 2)");
  expect(await page.locator("main").filter({ visible: true }).innerText()).not.toMatch(HEBREW);
  await draft.getByRole("button", { name: "Reject" }).click();
  await expect(draft).toHaveCount(0);
});

test("the Hebrew address is unchanged: Hebrew by default, with the language picker", async ({ page, request }) => {
  await page.context().addCookies([{ name: "guide-seen", value: "1", url: "http://localhost:3000" }]);
  await page.goto("/dev-login");
  await page.goto("/settings");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("radio", { name: "English" })).toBeVisible();
  // Shekels only: no choice of currency, not here and not for a new user.
  await expect(page.getByRole("group", { name: "מטבע" })).toHaveCount(0);
  // The Israeli brands only, and nothing new in the privacy policy.
  await page.goto("/fridges/new");
  await expect(page.getByRole("option", { name: "לנדרס" })).toHaveCount(1);
  await expect(page.getByRole("option", { name: "Liebherr" })).toHaveCount(0);
  await page.goto("/privacy");
  await expect(page.locator("header p > span").first()).toHaveCSS("display", "inline-block");
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(9);
  await page.goto("/bottles/new");
  await expect(page.getByText("כמה עלה בקבוק (₪, לא חובה)")).toBeVisible();
  await page.goto("/dev-login?as=new");
  await expect(page.getByRole("textbox").first()).toBeVisible();
  await expect(page.getByRole("group", { name: "מטבע" })).toHaveCount(0);
  expect((await (await request.get("/manifest.webmanifest")).json()).lang).toBe("he");
});

test("connecting an AI through the English address is approved there, and the Hebrew address works as before", async ({ page, request }) => {
  test.setTimeout(90_000);
  const he = await (await request.get("/.well-known/oauth-protected-resource")).json();
  expect(he.authorization_servers[0]).toContain("/auth/v1");
  const resource = await (await request.get(`${EN}/.well-known/oauth-protected-resource`)).json();
  expect(resource).toMatchObject({ resource: `${EN}/api/mcp`, authorization_servers: [EN], resource_name: "Wine Cellar" });
  const server = await (await request.get(`${EN}/.well-known/oauth-authorization-server`)).json();
  expect(server.issuer).toBe(EN);

  // An AI registers itself, then sends the person to approve.
  const callback = "http://localhost:3999/callback";
  const client = await (await request.post(server.registration_endpoint, {
    data: { client_name: "Test AI", redirect_uris: [callback], token_endpoint_auth_method: "none", grant_types: ["authorization_code"], response_types: ["code"] },
  })).json();
  const query = new URLSearchParams({
    client_id: client.client_id, redirect_uri: callback, response_type: "code", state: "s1", scope: "email",
    code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", code_challenge_method: "S256",
  });
  await page.goto(`${EN}/dev-login?as=friend`);
  await page.goto(`${server.authorization_endpoint}?${query}`);
  await expect(page).toHaveURL(new RegExp(`^${EN}/oauth/consent\\?authorization_id=`));
  await expect(page.getByRole("heading", { name: /Test AI/ })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  // Approving is a request of its own, and Auth refused it from this address (28 Dec 2026).
  await page.route(`${callback}**`, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "back at the AI" }));
  await page.waitForLoadState("networkidle"); // the button works only once the page is running
  await page.getByRole("button", { name: "Approve and continue" }).click();
  await expect(page).toHaveURL(new RegExp(`^${callback}\\?code=.*state=s1`));
});
