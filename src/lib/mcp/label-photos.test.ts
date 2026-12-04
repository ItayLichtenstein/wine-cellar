import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { cropWebLabel, savedLabels, wasRejected, CHECK_SAVED, findSmallLabels, stillSmallNote, formatLabelPhotos, isSmallLabel, labelKind, matchingWines, missingNote, savedNote, withLabels } from "./label-photos";
import { imageWidth, fridgePreview, labelPreview, serverThumb } from "../web-image";
import { THUMB, THUMB_MAX_CHARS } from "../label-image";
import type { Db } from "../fridges";

const site = "https://cellar.example";

describe("savedNote", () => {
  it("an exact match is saved, and the AI says it came from the web", () => {
    expect(savedNote("Yatir – Forest", "exact", site)).toContain("Yatir – Forest: label image saved (tell the user it is a photo from the web");
  });
  it("another vintage tells the AI what to say and where to replace it", () => {
    const n = savedNote("Yatir – Forest", "other_vintage", site);
    expect(n).toContain("another vintage");
    expect(n).toContain("Tell the user plainly");
    expect(n).toContain(`${site}/labels`);
  });
  it("a similar label is flagged too", () => {
    expect(savedNote("X", "similar", site)).toContain("not sure");
  });
});

describe("missingNote", () => {
  it("is empty when nothing is missing", () => {
    expect(missingNote(0, site)).toBe("");
  });
  it("points to the label photos page", () => {
    expect(missingNote(3, site)).toContain(`3 wine(s)`);
    expect(missingNote(3, site)).toContain(`${site}/labels`);
  });
});

describe("labelKind", () => {
  it("tells none, the user's own and the web apart by the path", () => {
    expect(labelKind(null)).toBe("none");
    expect(labelKind("c1/w1-123.webp")).toBe("own");
    expect(labelKind("c1/web-abc.webp")).toBe("web");
  });
});

describe("formatLabelPhotos", () => {
  const wines = [
    { winery: "Yatir", name: "Forest", label_image_path: "c1/web-1.webp" },
    { winery: "Yatir", name: "Petit Verdot", label_image_path: null },
    { winery: "Castel", name: "Grand Vin", label_image_path: "c1/w-1.webp" },
  ];
  it("lists the matching wines with where their photo came from", () => {
    const out = formatLabelPhotos(wines, "yatir", site);
    expect(out).toContain("Yatir – Forest: from the web");
    expect(out).toContain("Yatir – Petit Verdot: none yet");
    expect(out).not.toContain("Castel");
  });
  it("says nothing when no wine matches", () => {
    expect(formatLabelPhotos(wines, "zzz", site)).toBe("");
  });
});

describe("withLabels", () => {
  const reply = { content: [{ type: "text" as const, text: "Saved." }] };
  it("keeps the error mark of a failed reply", () => {
    expect(withLabels({ ...reply, isError: true }, [{ who: "Yatir – Forest", jpeg: "AAA" }], CHECK_SAVED).isError).toBe(true);
  });
  it("adds what to check, then each label's name and image after the text", () => {
    const out = withLabels(reply, [{ who: "Yatir – Forest", jpeg: "AAA" }], CHECK_SAVED);
    expect(out.content.map((c) => c.type)).toEqual(["text", "text", "text", "image"]);
    expect(out.content[1]).toMatchObject({ text: CHECK_SAVED });
    expect(out.content[3]).toEqual({ type: "image", data: "AAA", mimeType: "image/jpeg" });
  });
  it("leaves the reply as it is without photos", () => {
    expect(withLabels(reply, [], CHECK_SAVED)).toBe(reply);
  });
  it("tells the AI to look and to replace a bad photo", () => {
    expect(CHECK_SAVED).toContain("crooked");
    expect(CHECK_SAVED).toContain("set_label_photo");
  });
});

describe("matchingWines", () => {
  it("matches winery and name together, ignoring case", () => {
    const wines = [{ winery: "Yatir", name: "Forest" }, { winery: "Galil", name: "Alon" }];
    expect(matchingWines(wines, "yatir forest")).toEqual([wines[0]]);
  });
});

describe("labelPreview", () => {
  it("a small JPEG, at most 320px on its long side", async () => {
    const big = await sharp({ create: { width: 900, height: 1200, channels: 3, background: "#884422" } }).webp().toBuffer();
    const preview = (await labelPreview(big))!;
    expect(preview.width).toBe(900);
    const meta = await sharp(Buffer.from(preview.jpeg, "base64")).metadata();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width!, meta.height!)).toBe(320);
  });
  it("null for something that is not an image", async () => {
    expect(await labelPreview(Buffer.from("not an image"))).toBeNull();
  });
});

describe("small label photos", () => {
  const png = (width: number) => sharp({ create: { width, height: Math.round(width * 1.4), channels: 3, background: "#884422" } }).png().toBuffer();

  it("a label under 320px is small, 320px and up is sharp enough", () => {
    expect(isSmallLabel(180)).toBe(true);
    expect(isSmallLabel(320)).toBe(false);
  });

  it("reads the width from the image, and null for something else", async () => {
    expect(await imageWidth(await png(180))).toBe(180);
    expect(await imageWidth(Buffer.from("not an image"))).toBeNull();
  });

  it("lists only the wines whose photo is small, skipping wines without one", async () => {
    const files: Record<string, Buffer> = { "a.png": await png(180), "b.png": await png(900) };
    const db = {
      storage: {
        from: () => ({
          download: async (path: string) => ({ data: files[path] ? new Blob([new Uint8Array(files[path])]) : null }),
        }),
      },
    } as unknown as Db;
    const wines = [
      { winery: "Old", name: "Tiny", label_image_path: "a.png" },
      { winery: "New", name: "Sharp", label_image_path: "b.png" },
      { winery: "No", name: "Photo", label_image_path: null },
    ];
    expect(await findSmallLabels(db, wines)).toEqual([{ winery: "Old", name: "Tiny", width: 180 }]);
  });
});

describe("stillSmallNote", () => {
  it("says a photo is sharper but still small, and nothing for a sharp one", () => {
    expect(stillSmallNote(240, 180)).toContain("180px → 240px");
    expect(stillSmallNote(240, 180)).toContain("still under 320px");
    expect(stillSmallNote(400, 180)).toBe("");
  });
});

describe("serverThumb", () => {
  it("makes a 144×192 WebP data URL the database accepts", async () => {
    const big = await sharp({ create: { width: 900, height: 1400, channels: 3, background: "#884422" } }).webp().toBuffer();
    const thumb = await serverThumb(big);
    expect(thumb).toMatch(/^data:image\/webp;base64,/);
    expect(thumb!.length).toBeLessThanOrEqual(THUMB_MAX_CHARS);
    const meta = await sharp(Buffer.from(thumb!.split(",")[1], "base64")).metadata();
    expect([meta.width, meta.height]).toEqual([THUMB.width, THUMB.height]);
  });

  it("null for something that is not an image", async () => {
    expect(await serverThumb(Buffer.from("not an image"))).toBeNull();
  });
});

describe("the AI sees the fridge view too", () => {
  it("shows the photo and then its fridge thumbnail", async () => {
    const big = await sharp({ create: { width: 900, height: 1400, channels: 3, background: "#884422" } }).webp().toBuffer();
    const fridge = await fridgePreview(big);
    const meta = await sharp(Buffer.from(fridge!, "base64")).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["jpeg", THUMB.width, THUMB.height]);
    const shown = savedLabels("Yatir – Forest", { preview: { jpeg: "A" }, fridge });
    expect(shown.map((s) => s.who)).toEqual(["Yatir – Forest – the photo (bottle card)", "Yatir – Forest – in the fridge (the middle of the photo)"]);
    expect(CHECK_SAVED).toContain("fridge");
  });
});

describe("photos the user rejected earlier", () => {
  it("knows a link the user rejected, ignoring case and a trailing slash", () => {
    const s = { pending: null, rejected: ["https://shop.example/Wine/"] };
    expect(wasRejected(s, "https://shop.example/wine")).toBe(true);
    expect(wasRejected(s, "https://shop.example/other")).toBe(false);
    expect(wasRejected(undefined, "https://shop.example/wine")).toBe(false);
  });
  it("wine_details says a suggestion waits and which links were rejected", () => {
    const wines = [{ id: "w1", winery: "Yatir", name: "Forest", label_image_path: null }];
    const out = formatLabelPhotos(wines, "yatir", site, new Map([["w1", { pending: "https://a.example/1", rejected: ["https://b.example/2"] }]]));
    expect(out).toContain("waits for the user's approval");
    expect(out).toContain("https://b.example/2");
  });
});

describe("cropping a saved photo", () => {
  it("never cuts the user's own photo, or a wine with none", async () => {
    const db = {} as Db; // not reached: refused before any download
    const box = { left: 0, top: 0, right: 1000, bottom: 600 };
    expect(await cropWebLabel(db, "c", "c/own-photo.webp", "https://shop.example/w", "exact", box)).toMatchObject({ ok: false });
    expect(await cropWebLabel(db, "c", null, "https://shop.example/w", "exact", box)).toMatchObject({ ok: false });
  });
});
