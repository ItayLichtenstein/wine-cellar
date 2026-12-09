import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

const TEXT = {
  he: { row: "דיווח על בעיה", send: "שליחה", sent: "תודה, הדיווח נשלח" },
  en: { row: "Report a problem", send: "Send", sent: "Thanks, your report was sent" },
};

for (const lang of ["he", "en"] as const) {
  test(`a sent report says so, then the sheet closes by itself (${lang})`, async ({ page }) => {
    const t = TEXT[lang];
    await signIn(page, lang);
    // The database side (5 an hour, saving) has its own pgTAP test; here only the sheet.
    await page.route("**/rest/v1/rpc/report_feedback", (route) => route.fulfill({ json: true }));
    await page.locator('nav button[aria-haspopup="dialog"]').tap();
    await page.getByRole("button", { name: t.row }).tap();
    const sheet = page.getByRole("dialog", { name: t.row });
    await expect(sheet).toBeVisible();
    await sheet.locator("textarea").fill("e2e check");
    await sheet.getByRole("button", { name: t.send }).tap();
    // A clear "sent", instead of an empty box that looks ready for another report.
    await expect(sheet.getByRole("status")).toContainText(t.sent);
    await expect(sheet.locator("textarea")).toHaveCount(0);
    await expect(sheet).toBeHidden({ timeout: 5000 });
  });
}
