import { describe, expect, it } from "vitest";
import { addressToOpen, isInAppBrowser, outsideLink } from "./in-app-browser";

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const SAFARI = `${IOS} Version/18.5 Mobile/15E148 Safari/604.1`;
const CHROME_IOS = `${IOS} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`;
const X = `${IOS} Mobile/15E148 Twitter for iPhone/11.20`;
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const WEBVIEW = ANDROID.replace("Pixel 7)", "Pixel 7; wv)").replace("Chrome/", "Version/4.0 Chrome/");
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";

describe("isInAppBrowser", () => {
  it.each([["X", X], ["an unnamed app", `${IOS} Mobile/15E148`], ["Instagram", `${IOS} Mobile/15E148 Instagram 380.0`], ["an Android app", WEBVIEW]])("%s", (_, ua) => {
    expect(isInAppBrowser(ua, "", false)).toBe(true);
  });
  it.each([["Safari", SAFARI], ["Chrome on iPhone", CHROME_IOS], ["Chrome on Android", ANDROID], ["a Mac", MAC]])("not %s", (_, ua) => {
    expect(isInAppBrowser(ua, "", false)).toBe(false);
  });
  it("an iPhone that came from X, even when it says Safari", () => {
    expect(isInAppBrowser(SAFARI, "https://t.co/abc", false)).toBe(true);
    expect(isInAppBrowser(SAFARI, "https://t.company.com/", false)).toBe(false);
    expect(isInAppBrowser(MAC, "https://t.co/abc", false)).toBe(false);
  });
  it("not our own app from the home screen", () => {
    expect(isInAppBrowser(`${IOS} Mobile/15E148`, "", true)).toBe(false);
  });
});

describe("outsideLink", () => {
  const page = "https://a.example/login?next=%2Fjoin%2Fx";
  it("keeps the whole address", () => {
    expect(outsideLink(page, X)).toBe("x-safari-https://a.example/login?next=%2Fjoin%2Fx");
    expect(outsideLink(page, WEBVIEW)).toMatch(/^intent:\/\/a\.example\/login\?next=%2Fjoin%2Fx#Intent;scheme=https;/);
  });
  it("only a web page", () => expect(outsideLink("javascript:alert(1)", X)).toBeNull());
});

describe("addressToOpen", () => {
  const token = "a".repeat(64);
  const none = () => null;
  it("leaves the failed attempt behind", () => {
    expect(addressToOpen("https://a.example/login?error=auth", none)).toBe("https://a.example/login");
    expect(addressToOpen("https://a.example/login?next=%2Fai&error=auth", none)).toBe("https://a.example/login?next=%2Fai");
  });
  it("takes an invitation along", () => {
    const stored = (key: string) => (key === "invite-token" ? token : null);
    const link = addressToOpen("https://a.example/login?next=/join", stored);
    expect(link).toBe(`https://a.example/join#${token}`);
    expect(outsideLink(link, WEBVIEW)).toContain(`intent://a.example/join#${token}#Intent;`);
    expect(addressToOpen("https://a.example/login?next=/friend-invite", stored)).toBe("https://a.example/login?next=%2Ffriend-invite");
    expect(addressToOpen("https://a.example/login?next=/join", () => "<b>")).toBe("https://a.example/login?next=%2Fjoin");
  });
});
