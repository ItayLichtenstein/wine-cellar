import { describe, expect, it } from "vitest";
import robots from "./robots";

describe("robots.txt", () => {
  const rules = robots().rules as { allow: string[]; disallow: string };

  it("lets a link preview read the home page and the picture", () => {
    expect(rules.allow).toEqual(expect.arrayContaining(["/$", "/?", "/login", "/opengraph-image"]));
  });

  it("keeps everything else closed, also view links", () => {
    expect(rules.disallow).toBe("/");
    expect(rules.allow).not.toContain("/");
    expect(rules.allow.some((path) => path.startsWith("/shared"))).toBe(false);
  });
});
