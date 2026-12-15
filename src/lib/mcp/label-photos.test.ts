import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { bestLink, checkedMatch, linkYear, cropWebLabel, savedLabels, wasRejected, CHECK_SAVED, findSmallLabels, stillSmallNote, formatLabelPhotos, formatOptions, PICK_OPTION, isSmallLabel, labelKind, matchingWines, missingNote, savedNote, withLabels } from "./label-photos";
import { blockedReason, imageWidth, fridgePreview, labelPreview, optionPreview, processImage, serverThumb } from "../web-image";
import { THUMB, THUMB_MAX_CHARS } from "../label-image";
import type { Db } from "../fridges";
import { checkImageUrl } from "../web-address";
import { IMAGE_LINKS } from "../drink-window-sources";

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
    expect(await cropWebLabel(db, "c", { winery: "W", name: "N" }, "c/own-photo.webp", "https://shop.example/w", "exact", box)).toMatchObject({ ok: false });
    expect(await cropWebLabel(db, "c", { winery: "W", name: "N" }, null, "https://shop.example/w", "exact", box)).toMatchObject({ ok: false });
  });
});

describe("formatOptions", () => {
  it("lists every option, shows only the working ones, and names each image", () => {
    const { lines, shown } = formatOptions([
      {
        who: "CVNE – Viña Real",
        options: [
          { link: "https://a.example/w", ok: false, reason: "the site blocks automatic downloads (403)" },
          { link: "https://b.example/w", ok: true, width: 281, jpeg: "AAA" },
        ],
      },
    ]);
    expect(lines[0]).toBe("CVNE – Viña Real: 1 of 2 option(s) work.");
    expect(lines[1]).toContain("option 1 (https://a.example/w): does not work – the site blocks");
    expect(lines[2]).toContain("option 2 (https://b.example/w): works, label 281px wide");
    expect(shown).toEqual([{ who: "CVNE – Viña Real – option 2", jpeg: "AAA" }]);
  });
  it("says when an option is not sharper than the current photo, and how to save it anyway", () => {
    const { lines, shown } = formatOptions([{ who: "W – N", options: [{ link: "https://b.example/w", ok: true, width: 150, jpeg: "B", current: 300 }] }]);
    expect(lines[1]).toContain("Not sharper than the wine's current photo (300px)");
    expect(lines[1]).toContain("current_is_wrong: true");
    // The AI still sees it: only the AI can tell that the current photo is wrong.
    expect(shown).toHaveLength(1);
  });
  it("asks the AI itself to judge a saved photo (the server no longer does)", () => {
    expect(CHECK_SAVED).toContain("Read the winery and the wine's name");
    expect(CHECK_SAVED).toContain("current_is_wrong: true");
  });
  it("tells the AI to read the label and save its pick with set_label_photo", () => {
    expect(PICK_OPTION).toContain("set_label_photo");
    expect(PICK_OPTION).toContain("vintage");
  });
});

describe("processImage", () => {
  // A shop photo: a dark bottle lying on its side on white, neck on the right, a light label near its base.
  const lyingBottle = async () => {
    const w = 900, h = 900, top = 350, bh = 200;
    const px = Buffer.alloc(w * h * 3, 255);
    for (let x = 60; x < 840; x++) {
      const neck = x > 600;
      const y0 = neck ? top + 70 : top, y1 = neck ? top + bh - 70 : top + bh;
      for (let y = y0; y < y1; y++) {
        const label = x > 120 && x < 360 && y > top + 15 && y < top + bh - 15;
        // Some noise on the bottle, so it reads as a photo and not a flat graphic.
        for (let c = 0; c < 3; c++) px[(y * w + x) * 3 + c] = (label ? 205 : 25) + ((((y * w + x) * 3 + c) * 2654435761) >>> 0) % 41;
      }
    }
    return sharp(px, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
  };
  it("stands a lying bottle up and keeps its label, upright", async () => {
    const img = await processImage(await lyingBottle());
    expect(img.ok).toBe(true);
    if (!img.ok) return;
    const meta = await sharp(img.webp).metadata();
    // Upright: the saved label is taller than wide or near it, not a wide strip of bottle.
    expect(meta.height!).toBeGreaterThan(meta.width! * 0.9);
  });
  it("draws an option as the card photo beside the fridge view", async () => {
    const img = await processImage(await lyingBottle());
    if (!img.ok) throw new Error(img.reason);
    const jpeg = await optionPreview(img.webp);
    const meta = await sharp(Buffer.from(jpeg!, "base64")).metadata();
    expect(meta.height).toBe(240);
    expect(meta.format).toBe("jpeg");
  });
});

describe("blockedReason", () => {
  it("sends the AI from a blocked page to the photo's own link", () => {
    const r = blockedReason(new URL("https://shop.example/products/vina-real-2015"), 403);
    expect(r).toContain("403");
    expect(r).toContain("photo's own link");
  });
  it("sends the AI to another site when even the photo is blocked", () => {
    const r = blockedReason(new URL("https://shop.example/img/vina-real.JPG"), 403);
    expect(r).toContain("another site");
    expect(r).not.toContain("photo's own link");
  });
});

describe("image links", () => {
  it("a photo link with Hebrew in it is accepted", () => {
    const got = checkImageUrl("https://shop.example.co.il/uploads/רקנאטי-ספיישל-רזרב.jpeg");
    expect(got.ok).toBe(true);
  });
  it("the AI is told that photos are rarely blocked", () => {
    expect(IMAGE_LINKS).toContain(".jpg");
    expect(IMAGE_LINKS).toContain("almost never");
  });
});

describe("notSavedLine", () => {
  it("says which sites failed, and when they were all one site", async () => {
    const { notSavedLine } = await import("./label-photos");
    const one = notSavedLine("W – N", [
      { link: "https://static.millesima.com/a.jpg", reason: "too small" },
      { link: "https://www.millesima.fr/b.html", reason: "too small" },
    ]);
    expect(one).toContain("NOT saved – static.millesima.com, millesima.fr: too small.");
    expect(one).toContain("from one site (millesima): try other sites now");
    const two = notSavedLine("W – N", [
      { link: "https://a.example/x", reason: "blocked" },
      { link: "https://b.example/y", reason: "blocked" },
    ]);
    expect(two).not.toContain("one site");
    expect(notSavedLine("W – N", [{ link: "https://a.example/x", reason: "blocked" }])).not.toContain("one site");
    const { siteOf } = await import("./label-photos");
    expect(siteOf("https://www.haturki.co.il/p/1")).toBe("haturki");
    expect(siteOf("https://shop.example.com.au/x")).toBe("example");
  });
});

describe("keepGoing", () => {
  it("tells the AI to go on by itself, on sites not tried yet", async () => {
    const { keepGoing } = await import("./label-photos");
    const line = keepGoing(2);
    expect(line).toMatch(/^KEEP GOING: 2 wine/);
    expect(line).toContain("sites not tried yet");
    expect(line).toContain("Do not answer or ask the user yet");
    expect(keepGoing(0)).toBe("");
  });
});

describe("what the AI tells the user", () => {
  it("says whether searching again may help, without the technical side", async () => {
    const t = (await import("./label-photos")).tellUser("https://app.example");
    expect(t).toContain("searching again later may help");
    expect(t).toContain("searching again will not help");
    expect(t).toContain("https://app.example/labels");
    expect(t).toContain("never the technical side");
    expect(t).toContain("which wines got a photo and which did not");
  });
});

describe("tolerant label tool input", () => {
  it("reads an unknown or missing match as exact", async () => {
    const { matchFrom } = await import("./label-photos");
    expect(matchFrom("similar")).toBe("similar");
    expect(matchFrom("Exact match")).toBe("exact");
    expect(matchFrom(undefined)).toBe("exact");
  });
  it("keeps a label box within 0–1000 and refuses an empty one", async () => {
    const { boxFrom } = await import("./label-photos");
    expect(boxFrom({ left: -5, top: 100, right: 1200, bottom: 900 })).toEqual({ left: 0, top: 100, right: 1000, bottom: 900 });
    expect(boxFrom({ left: 500, top: 100, right: 400, bottom: 900 })).toBeNull();
    expect(boxFrom({ left: 0, top: 0, right: 10 })).toBeNull();
    expect(boxFrom(undefined)).toBeNull();
  });
  it("tells a photo refused for size apart", async () => {
    const { refusedAsSmall } = await import("./label-photos");
    const { tooSmall } = await import("../label-image");
    expect(refusedAsSmall(tooSmall(150, 300) ?? "")).toBe(true);
    expect(refusedAsSmall("the photo is not a wine label")).toBe(false);
  });
});

describe("several links per wine", () => {
  it("tries each link once, in order, at most 8", async () => {
    const { linksToTry } = await import("./label-photos");
    expect(linksToTry(" https://a/1.jpg ", ["https://b/2.jpg", "https://a/1.jpg", " "])).toEqual(["https://a/1.jpg", "https://b/2.jpg"]);
    expect(linksToTry("", ["https://b/2.jpg"])).toEqual(["https://b/2.jpg"]);
    expect(linksToTry("https://x/0", Array.from({ length: 12 }, (_, i) => `https://s${i}/p.jpg`))).toHaveLength(8);
  });
  it("says why each site failed, by site", async () => {
    const { whyNone } = await import("./label-photos");
    expect(whyNone([{ link: "https://shop.example/p/1", reason: "blocked" }, { link: "not a link", reason: "bad" }])).toBe("shop.example: blocked; not a link: bad");
  });
});

describe("the AI keeps searching", () => {
  it("tells it to go on by itself when wines are left", async () => {
    const { keepGoing } = await import("./label-photos");
    expect(keepGoing(0)).toBe("");
    expect(keepGoing(3)).toContain("3 wine(s) are not saved yet");
    expect(keepGoing(3)).toContain("Do not answer or ask the user yet");
  });
  it("says to search again before answering", async () => {
    expect((await import("./label-photos")).tellUser("https://x")).toContain("only after searching");
    const { SEARCH_RULES } = await import("./label-photos");
    expect(SEARCH_RULES).toContain("up to 3 rounds, before you answer or ask the user");
    expect(SEARCH_RULES).toContain("several different sites in one call");
    expect(SEARCH_RULES).toContain("do not send that site again");
  });
});

describe("checkedMatch", () => {
  it("a page or a label of another year is never an exact match", () => {
    expect(checkedMatch("exact", "https://shop.example/product-page/margalit-cabernet-2014-750ml", null, [2016])).toEqual({ match: "other_vintage", year: 2014 });
    expect(checkedMatch("exact", "https://shop.example/margalit-2016", 2005, [2016])).toEqual({ match: "other_vintage", year: 2005 });
    expect(checkedMatch("similar", "https://shop.example/x", 2005, [2016])).toEqual({ match: "similar", year: 2005 });
  });
  it("trusts the AI when the year fits, is unknown, or is only a date or size in an image's address", () => {
    expect(checkedMatch("exact", "https://shop.example/nelin-2019", null, [2019, 2021]).match).toBe("exact");
    expect(checkedMatch("exact", "https://shop.example/nelin", null, [2021]).match).toBe("exact");
    expect(checkedMatch("exact", "https://shop.example/nelin-2019", null, [null]).match).toBe("exact");
    expect(linkYear("https://x.example/uploads/2022/09/20220613_124656.jpg")).toBeNull();
    expect(linkYear("https://x.example/a-2019-2020")).toBeNull();
    expect(linkYear("not a link")).toBeNull();
  });
});

describe("bestLink", () => {
  const img = (found: boolean) => ({ ok: true as const, webp: Buffer.from(""), width: 400, found });
  const web: Record<string, ReturnType<typeof img> | { ok: false; reason: string }> = { scene: img(false), shop: img(true), scene2: img(false), bad: { ok: false, reason: "blocked" } };
  const run = (links: string[]) => bestLink(links, async (l) => web[l]);
  it("prefers the first photo where the label was found over a scene before it", async () => {
    expect((await run(["bad", "scene", "shop"])).best?.link).toBe("shop");
  });
  it("uses a whole photo when nothing better works, and says what failed", async () => {
    const r = await run(["scene", "bad", "scene2"]);
    expect(r.best?.link).toBe("scene");
    expect(r.failed).toEqual([{ link: "bad", reason: "blocked" }]);
    expect((await run(["bad"])).best).toBeNull();
  });
});

describe("processImage: found", () => {
  const svg = (inner: string, w = 300, h = 1000) => sharp(Buffer.from(`<svg width="${w}" height="${h}"><rect width="100%" height="100%" fill="#fff"/>${inner}</svg>`)).png().toBuffer();
  const bottle = `<rect x="120" y="10" width="60" height="300" fill="#231"/><rect x="50" y="300" width="200" height="690" fill="#231"/><rect x="50" y="550" width="200" height="260" fill="#eee"/><text x="60" y="680" font-size="40">LABEL</text>`;
  it("a bottle alone on white: found, and the label keeps its full width", async () => {
    const r = await processImage(await svg(bottle));
    expect(r).toMatchObject({ ok: true, found: true });
    expect(r.ok && r.frame).toMatchObject({ left: 0, right: 1000 });
  });
  it("a tall phone photo full of things: not found", async () => {
    const shelves = Array.from({ length: 60 }, (_, i) => `<rect x="${(i * 53) % 300}" y="${Math.floor(i / 6) * 100}" width="30" height="80" fill="hsl(${i * 37},70%,${20 + (i % 5) * 15}%)"/>`).join("");
    expect(await processImage(await svg(shelves + bottle))).toMatchObject({ ok: true, found: false });
  });
});
