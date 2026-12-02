import { describe, expect, it } from "vitest";
import { decodeThumb, isWineId, thumbLink } from "./thumb-link";

const id = "84f1f777-3e66-4e40-89e1-071d15c3da73";

describe("thumbLink", () => {
  it("links a wine with a photo, and the link changes when the wine does", () => {
    const a = thumbLink({ id, label_image_path: "c/x.webp", updated_at: "2026-12-01T10:00:00+00:00" });
    const b = thumbLink({ id, label_image_path: "c/x.webp", updated_at: "2026-12-02T10:00:00+00:00" });
    expect(a).toBe(`/api/thumb/${id}?v=${Date.parse("2026-12-01T10:00:00Z")}`);
    expect(a).not.toBe(b);
  });

  it("no photo, no link", () => {
    expect(thumbLink({ id, label_image_path: null, updated_at: "2026-12-01T10:00:00Z" })).toBeNull();
  });
});

describe("decodeThumb", () => {
  it("returns the image inside our data: URLs", () => {
    const t = decodeThumb("data:image/webp;base64," + Buffer.from("abc").toString("base64"));
    expect(t?.type).toBe("image/webp");
    expect(t?.bytes.toString()).toBe("abc");
  });

  it("refuses anything else (an SVG, another scheme, or nothing)", () => {
    expect(decodeThumb("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
    expect(decodeThumb("https://example.com/a.webp")).toBeNull();
    expect(decodeThumb(null)).toBeNull();
  });
});

describe("isWineId", () => {
  it("accepts only a uuid", () => {
    expect(isWineId(id)).toBe(true);
    expect(isWineId("../etc")).toBe(false);
  });
});
