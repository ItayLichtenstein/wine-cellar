import { describe, expect, it } from "vitest";
import { fullSizeUrl } from "./full-size-url";

describe("fullSizeUrl", () => {
  it("drops a Shopify size from the file name", () => {
    expect(fullSizeUrl("https://shop.example/files/wine_300x300.jpg?v=12")).toBe("https://shop.example/files/wine.jpg?v=12");
    expect(fullSizeUrl("https://shop.example/files/wine_medium.png")).toBe("https://shop.example/files/wine.png");
  });
  it("drops a WordPress size from the file name", () => {
    expect(fullSizeUrl("https://shop.example/uploads/2024/05/bottle-300x450.jpg")).toBe("https://shop.example/uploads/2024/05/bottle.jpg");
  });
  it("drops a width from the query", () => {
    expect(fullSizeUrl("https://cdn.example/img/bottle.jpg?width=240&q=80")).toBe("https://cdn.example/img/bottle.jpg?q=80");
  });
  it("leaves a link without a size marker, and a broken link, alone", () => {
    expect(fullSizeUrl("https://winery.example/labels/cabernet-2019.jpg")).toBeNull();
    expect(fullSizeUrl("not a link")).toBeNull();
  });
});
