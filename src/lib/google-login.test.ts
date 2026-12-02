import { describe, expect, it } from "vitest";
import { readGoogleLogin, sha256Hex } from "./google-login";

const form = { credential: "header.payload.sig", g_csrf_token: "abc" };

describe("readGoogleLogin", () => {
  it("accepts a post whose CSRF token matches the cookie", () => {
    expect(readGoogleLogin(form, { csrf: "abc", nonce: "n1", next: "/stats" })).toEqual({
      credential: "header.payload.sig",
      nonce: "n1",
      next: "/stats",
    });
  });

  it("rejects a CSRF mismatch or a missing cookie", () => {
    expect(readGoogleLogin(form, { csrf: "other", nonce: "n1" })).toBeNull();
    expect(readGoogleLogin(form, { nonce: "n1" })).toBeNull();
  });

  it("rejects a post without a nonce or a credential", () => {
    expect(readGoogleLogin(form, { csrf: "abc" })).toBeNull();
    expect(readGoogleLogin({ g_csrf_token: "abc" }, { csrf: "abc", nonce: "n1" })).toBeNull();
  });

  it("never sends the user off the site afterwards", () => {
    expect(readGoogleLogin(form, { csrf: "abc", nonce: "n1", next: "https://evil.example" })?.next).toBe("/");
  });
});

describe("sha256Hex", () => {
  it("matches the known digest", async () => {
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
