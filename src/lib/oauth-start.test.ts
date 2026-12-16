import { describe, expect, it } from "vitest";
import { consentPathFrom } from "./oauth-start";

describe("consentPathFrom", () => {
  it("keeps only the authorization id, as a path on our own address", () => {
    expect(consentPathFrom("https://main.example/oauth/consent?authorization_id=abc-123&x=1")).toBe("/oauth/consent?authorization_id=abc-123");
  });
  it("refuses anything that is not the consent page with a proper id", () => {
    for (const bad of [null, "", "/oauth/consent", "https://main.example/oauth/consent", "https://evil.example/cb?authorization_id=abc", "https://main.example/oauth/consent?authorization_id=a%2F..%2Fb", "https://client.example/cb?error=invalid_request"]) {
      expect(consentPathFrom(bad)).toBeNull();
    }
  });
});
