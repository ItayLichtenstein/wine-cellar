import { describe, expect, it } from "vitest";
import { findPageImage, pageImage, wineWords } from "./page-image";

const page = "https://shop.example.com/wines/alon-2022";

describe("findPageImage", () => {
  it("decodes an entity once, not twice", () => {
    expect(findPageImage('<meta property="og:image" content="https://cdn.example.com/a.jpg?x=1&amp;y=&amp;#47;">', page)).toBe("https://cdn.example.com/a.jpg?x=1&y=&#47;");
  });
  it("reads og:image", () => {
    expect(findPageImage('<head><meta property="og:image" content="https://cdn.example.com/a.jpg"></head>', page)).toBe("https://cdn.example.com/a.jpg");
  });

  it("does not care about attribute order or quotes", () => {
    expect(findPageImage("<meta content='https://cdn.example.com/b.png' property='og:image' />", page)).toBe("https://cdn.example.com/b.png");
  });

  it("prefers the https variant, then og:image, then twitter:image", () => {
    const html =
      '<meta name="twitter:image" content="https://x.example.com/t.jpg"><meta property="og:image" content="https://x.example.com/o.jpg"><meta property="og:image:secure_url" content="https://x.example.com/s.jpg">';
    expect(findPageImage(html, page)).toBe("https://x.example.com/s.jpg");
    expect(findPageImage('<meta name="twitter:image" content="https://x.example.com/t.jpg">', page)).toBe("https://x.example.com/t.jpg");
  });

  it("resolves a relative address against the page and decodes &amp;", () => {
    expect(findPageImage('<meta property="og:image" content="/img/alon.jpg?w=800&amp;h=800">', page)).toBe("https://shop.example.com/img/alon.jpg?w=800&h=800");
  });

  it("falls back to link rel=image_src", () => {
    expect(findPageImage('<link rel="image_src" href="https://cdn.example.com/c.webp">', page)).toBe("https://cdn.example.com/c.webp");
  });

  it("skips non-https images and pages without one", () => {
    expect(findPageImage('<meta property="og:image" content="http://cdn.example.com/a.jpg">', page)).toBeNull();
    expect(findPageImage('<meta property="og:image" content="data:image/png;base64,AAA">', page)).toBeNull();
    expect(findPageImage("<html><head><title>Alon</title></head></html>", page)).toBeNull();
  });
});

describe("schema.org product photo", () => {
  it("finds the product photo when the page has no preview tags", () => {
    const html = `<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"La Felisa","image":["//images.example.com/l.jpg"]}</script>`;
    expect(findPageImage(html, "https://shop.example.com/w/1")).toBe("https://images.example.com/l.jpg");
  });
  it("prefers the product photo over the preview tag, which is often a logo", () => {
    const html = `<meta property="og:image" content="https://a.example.com/logo.png"><script type="application/ld+json">{"@type":"Product","image":"https://a.example.com/bottle.jpg"}</script>`;
    expect(findPageImage(html, "https://shop.example.com/")).toBe("https://a.example.com/bottle.jpg");
  });
  it("falls back to the preview tag when the product data is broken", () => {
    const html = `<meta property="og:image" content="https://a.example.com/og.jpg"><script type="application/ld+json">{broken</script>`;
    expect(findPageImage(html, "https://shop.example.com/")).toBe("https://a.example.com/og.jpg");
  });
  it("says whether the photo came from the product data or only a preview tag", () => {
    const product = `<script type="application/ld+json">{"@type":"Product","image":"https://a.example.com/bottle.jpg"}</script>`;
    expect(pageImage(product, "https://shop.example.com/")).toEqual({ url: "https://a.example.com/bottle.jpg", product: true });
    expect(pageImage(`<meta property="og:image" content="https://a.example.com/og.jpg">`, "https://shop.example.com/")).toEqual({ url: "https://a.example.com/og.jpg", product: false });
  });
});

describe("a picture named after the wine", () => {
  const words = wineWords("Diamantakis", "Vidiano");
  const decanter = `<meta property="og:image" content=""><img src="https://cdn.example.com/logo.png" alt="Decanter"><img src="https://cdn.example.com/dec-diamantakis-vidiano-2024.jpeg" alt="Diamantakis, Vidiano, Crete, Greece, 2024">`;
  it("drops the words that say nothing (winery, domaine, red)", () => {
    expect(wineWords("Domaine du Castel", "Grand Vin")).toEqual(["castel", "grand", "vin"]);
    expect(wineWords("Château Mauvinon", "La Familia")).toEqual(["mauvinon", "familia"]);
  });
  it("finds the bottle on a review page with no product photo for previews", () => {
    expect(pageImage(decanter, "https://www.decanter.com/r/1", words)).toEqual({ url: "https://cdn.example.com/dec-diamantakis-vidiano-2024.jpeg", product: true });
  });
  it("needs two of the wine's words, so another wine on the page does not count", () => {
    const other = `<img src="https://cdn.example.com/x.jpg" alt="Diamantopetra Red">`;
    expect(pageImage(other, "https://shop.example.com/", words)).toBeNull();
  });
  it("takes the widest picture of a srcset", () => {
    const html = `<img src="s.jpg" srcset="https://c.example.com/a-300.jpg 300w, https://c.example.com/a.jpg 900w" alt="Diamantakis Vidiano">`;
    expect(pageImage(html, "https://shop.example.com/", words)?.url).toBe("https://c.example.com/a.jpg");
  });
  it("keeps the product data first, and works as before without words", () => {
    const html = `<script type="application/ld+json">{"@type":"Product","image":"https://a.example.com/bottle.jpg"}</script>` + decanter;
    expect(pageImage(html, "https://shop.example.com/", words)?.url).toBe("https://a.example.com/bottle.jpg");
    expect(pageImage(decanter, "https://www.decanter.com/r/1")).toBeNull();
  });
});
