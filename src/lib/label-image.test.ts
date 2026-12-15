import { describe, expect, it } from "vitest";
import { bottleBeside, bottleColumns, labelBand, coverCrop, fitSize, frameRect, sheetPad, labelCentre, labelPath, labelWindow, lyingTurn, moveFrame, notAPhoto, tooSmall, boxRect } from "./label-image";

describe("fitSize", () => {
  it("shrinks the longer side to the maximum, keeping the ratio", () => {
    expect(fitSize(4000, 3000)).toEqual({ width: 1200, height: 900 });
    expect(fitSize(3000, 4000)).toEqual({ width: 900, height: 1200 });
  });
  it("never enlarges a small photo", () => {
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

it("labelPath puts the photo in the cellar's own folder", () => {
  expect(labelPath("cellar-1", "wine-2", 123)).toBe("cellar-1/wine-2-123.webp");
});

describe("coverCrop", () => {
  it("cuts the sides of a wide photo, keeping the middle", () => {
    expect(coverCrop(1200, 800, 96, 128)).toEqual({ sx: 300, sy: 0, sw: 600, sh: 800 });
  });
  it("cuts top and bottom of a tall photo", () => {
    expect(coverCrop(600, 1600, 96, 128)).toEqual({ sx: 0, sy: 400, sw: 600, sh: 800 });
  });
  it("takes everything when the ratio already matches", () => {
    expect(coverCrop(300, 400, 96, 128)).toEqual({ sx: 0, sy: 0, sw: 300, sh: 400 });
  });
});

it("labelPath names a JPEG photo .jpg (Safari cannot write WebP)", () => {
  expect(labelPath("c", "w", 5, "image/jpeg")).toBe("c/w-5.jpg");
  expect(labelPath("c", "w", 5)).toBe("c/w-5.webp");
});

describe("labelWindow", () => {
  it("leaves a label-shaped or wide photo alone", () => {
    expect(labelWindow(900, 1200)).toBeNull();
    expect(labelWindow(1200, 800)).toBeNull();
  });

  it("cuts a 3:4 window around 68% of a whole-bottle photo", () => {
    expect(labelWindow(300, 1000)).toEqual({ left: 0, top: 480, width: 300, height: 400 });
  });

  it("stays inside the photo", () => {
    const w = labelWindow(500, 900)!;
    expect(w.top + w.height).toBeLessThanOrEqual(900);
    expect(w.top).toBeGreaterThanOrEqual(0);
  });
});

describe("labelCentre", () => {
  // A dark bottle 40px wide and 200px tall, with a light label on rows a..b.
  const bottle = (a: number, b: number, line?: number) => {
    const g = new Uint8Array(40 * 200).fill(30);
    for (let y = a; y < b; y++) if (y !== line) g.fill(220, y * 40, y * 40 + 40);
    return g;
  };
  it("finds a label lower than the usual guess", () => {
    expect(labelCentre(bottle(140, 190), 40, 200)).toBe(165);
  });
  it("a thin dark line printed across the label does not split it", () => {
    expect(labelCentre(bottle(140, 190, 160), 40, 200)).toBe(165);
  });
  it("null when no light band stands out (a dark label)", () => {
    expect(labelCentre(new Uint8Array(40 * 200).fill(30), 40, 200)).toBeNull();
  });
  it("the window follows the label it found", () => {
    expect(labelWindow(40, 200, bottle(140, 190))).toEqual({ left: 0, top: 138, width: 40, height: 55 });
  });
  it("a label taller than 3:4 stays whole, with its name at the top", () => {
    // Tignanello: the label is 1.4 times as tall as the bottle is wide.
    const w = labelWindow(40, 200, bottle(100, 156))!;
    expect(w.top).toBeLessThanOrEqual(100);
    expect(w.top + w.height).toBeGreaterThanOrEqual(156);
  });
});

describe("labelBand, by colour", () => {
  type RGB = [number, number, number];
  /** An RGB photo, 40×200, painted by a rule. */
  const paint = (colour: (x: number, y: number) => RGB) => {
    const p = new Uint8Array(40 * 200 * 3);
    for (let y = 0; y < 200; y++) for (let x = 0; x < 40; x++) p.set(colour(x, y), (y * 40 + x) * 3);
    return p;
  };
  const CREAM: RGB = [235, 225, 200];
  it("a dark picture in the middle of the label does not split it (a purple square on cream)", () => {
    const p = paint((x, y) => (y < 120 || y >= 180 ? [15, 12, 14] : y > 130 && y < 160 && x > 10 && x < 30 ? [95, 35, 75] : CREAM));
    expect(labelBand(p, 40, 200)).toEqual({ start: 120, length: 60 });
  });
  it("sees a cream label on pale green glass", () => {
    const p = paint((x, y) => (y < 130 || y >= 185 ? [170, 175, 90] : CREAM));
    expect(labelBand(p, 40, 200)).toEqual({ start: 130, length: 55 });
  });
  it("a white sticker on the neck is not taken for the glass", () => {
    const p = paint((x, y) => ((y > 62 && y < 88 && x > 8 && x < 32) || (y >= 125 && y < 185) ? CREAM : [20, 20, 20]));
    expect(labelBand(p, 40, 200)).toEqual({ start: 125, length: 60 });
  });
  it("glass that gets lighter towards the foot is not part of the label", () => {
    const p = paint((x, y) => (y >= 130 && y < 175 ? [245, 245, 240] : y >= 175 ? [150, 150, 70] : [90, 95, 20]));
    expect(labelBand(p, 40, 200)).toEqual({ start: 130, length: 45 });
  });
});

describe("bottleBeside", () => {
  /** A 100×100 white photo with a bottle (neck on top) at x 60–84, and maybe a box at x 5–44. */
  const photo = (box: boolean) => {
    const g = new Uint8Array(100 * 100).fill(255);
    const fill = (x0: number, x1: number, y0: number, y1: number) => {
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) g[y * 100 + x] = 40;
    };
    if (box) fill(5, 45, 0, 100);
    fill(69, 77, 10, 40);
    fill(60, 85, 40, 100);
    return g;
  };
  it("takes the bottle beside its gift box", () => {
    expect(bottleBeside(photo(true), 100, 100)).toEqual({ left: 60, top: 10, width: 25, height: 90 });
  });
  it("leaves a bottle that stands alone", () => {
    expect(bottleBeside(photo(false), 100, 100)).toBeNull();
  });
});

describe("bottleColumns", () => {
  // White photo, a dark bottle in the middle, a grey shadow at its foot on the left.
  const photo = (w: number, h: number) => {
    const g = new Uint8Array(w * h).fill(255);
    for (let y = 0; y < h; y++) for (let x = 40; x < 60; x++) g[y * w + x] = 30;
    for (let y = h - 8; y < h; y++) for (let x = 0; x < 40; x++) g[y * w + x] = 150;
    return g;
  };
  it("keeps the bottle and cuts the shadow beside it", () => {
    expect(bottleColumns(photo(80, 100), 80, 100)).toEqual({ left: 40, width: 20 });
  });
  it("keeps the photo as it is when there is nothing clear to cut", () => {
    expect(bottleColumns(new Uint8Array(80 * 100).fill(255), 80, 100)).toBeNull();
  });
});

describe("tooSmall", () => {
  it("refuses a first label narrower than 100px and tells the AI what to look for", () => {
    expect(tooSmall(80)).toContain("only 80px wide");
    expect(tooSmall(80)).toContain("larger photo");
  });
  it("accepts a first label of 100px and up: a winery's small photo of the whole bottle (Castel, 109px)", () => {
    expect(tooSmall(100)).toBeNull();
    expect(tooSmall(109)).toBeNull();
    expect(tooSmall(200)).toBeNull();
    expect(tooSmall(230)).toBeNull();
  });
  it("accepts 320px and up", () => {
    expect(tooSmall(320)).toBeNull();
    expect(tooSmall(320, 400)).toBeNull();
  });
  it("accepts a replacement only when it is clearly sharper than the current photo", () => {
    expect(tooSmall(240, 180)).toBeNull();
    expect(tooSmall(200, 180)).toContain("at least 225px");
    expect(tooSmall(200, 180)).not.toContain("current");
    expect(tooSmall(300, 300)).toContain("at least 320px");
  });
});

describe("lyingTurn", () => {
  // A dark bottle on white, lying: body (full height) on one side, a thin neck on the other.
  const lying = (neck: "left" | "right") => {
    const w = 300, h = 80;
    const g = new Uint8Array(w * h).fill(255);
    for (let x = 0; x < w; x++) {
      const isNeck = neck === "right" ? x > 210 : x < 90;
      const half = isNeck ? 12 : 38;
      for (let y = 40 - half; y < 40 + half; y++) g[y * w + x] = 30;
    }
    return { g, w, h };
  };
  it("turns a bottle with its neck on the right so the neck is on top", () => {
    const { g, w, h } = lying("right");
    expect(lyingTurn(g, w, h)).toBe(270);
  });
  it("turns a bottle with its neck on the left the other way", () => {
    const { g, w, h } = lying("left");
    expect(lyingTurn(g, w, h)).toBe(90);
  });
  it("leaves a standing bottle and a wide label photo as they are", () => {
    expect(lyingTurn(new Uint8Array(80 * 300).fill(30), 80, 300)).toBeNull();
    const label = new Uint8Array(300 * 120).fill(200);
    expect(lyingTurn(label, 300, 120)).toBeNull();
  });
});

describe("notAPhoto", () => {
  it("refuses a wide banner and a flat graphic", () => {
    expect(notAPhoto(320, 66, 133)).toMatch(/banner/);
    expect(notAPhoto(512, 512, 16)).toMatch(/flat graphic/);
  });
  it("lets a photo of a bottle or a label through", () => {
    expect(notAPhoto(1002, 1200, 175)).toBeNull();
    expect(notAPhoto(600, 380, 120)).toBeNull();
  });
});

describe("boxRect", () => {
  it("cuts the box an AI marked, with a small margin", () => {
    expect(boxRect(1000, 2000, { left: 300, top: 500, right: 700, bottom: 800 })).toEqual({ left: 270, top: 940, width: 460, height: 720 });
  });
  it("stays inside the image and accepts a box given the wrong way round", () => {
    expect(boxRect(100, 100, { left: 990, top: 990, right: 10, bottom: 10 })).toEqual({ left: 0, top: 0, width: 100, height: 100 });
  });
  it("refuses a box too small to be a label", () => {
    expect(boxRect(1000, 1000, { left: 500, top: 500, right: 520, bottom: 900 })).toBeNull();
  });
});

describe("moveFrame", () => {
  const box = { left: 100, top: 100, right: 900, bottom: 900 };
  it("moves a corner and keeps the frame inside the photo", () => {
    expect(moveFrame(box, "tl", 50, 200)).toEqual({ left: 150, top: 300, right: 900, bottom: 900 });
    expect(moveFrame(box, "br", 300, 300)).toEqual({ left: 100, top: 100, right: 1000, bottom: 1000 });
  });
  it("lets the frame reach into the white margin, and no further", () => {
    const pad = { x: 500, y: 100 };
    expect(moveFrame(box, "tl", -900, -150, pad)).toEqual({ left: -500, top: -50, right: 900, bottom: 900 });
    expect(moveFrame(box, "br", 900, 900, pad)).toEqual({ left: 100, top: 100, right: 1500, bottom: 1100 });
    expect(moveFrame(box, "move", -900, 0, pad)).toEqual({ left: -500, top: 100, right: 300, bottom: 900 });
  });
  it("never makes the frame smaller than a label", () => {
    expect(moveFrame(box, "tr", -900, 900)).toEqual({ left: 100, top: 820, right: 180, bottom: 900 });
  });
  it("moves the whole frame up to the photo's edge", () => {
    expect(moveFrame(box, "move", -500, 40)).toEqual({ left: 0, top: 140, right: 800, bottom: 940 });
  });
});

describe("the frame in a photo's name", () => {
  it("renames a photo with a new frame, keeping its stem and type", async () => {
    const { framedPath } = await import("./label-image");
    expect(framedPath("c/web-ab.webp", { left: 1, top: 2, right: 999, bottom: 998 })).toBe("c/web-ab-f1-2-999-998.webp");
    expect(framedPath("c/web-ab-f1-2-999-998.webp", { left: 0, top: 0, right: 500, bottom: 500 })).toBe("c/web-ab-f0-0-500-500.webp");
    expect(framedPath("c/w1-1733.jpg", { left: 10, top: 20, right: 900, bottom: 950 })).toBe("c/w1-1733-f10-20-900-950.jpg");
  });
  it("reads the frame back from the name", async () => {
    const { frameOf, frameTag } = await import("./label-image");
    expect(frameOf(`c/web-ab${frameTag({ left: 10.4, top: 20, right: 900, bottom: 950 })}.webp`)).toEqual({ left: 10, top: 20, right: 900, bottom: 950 });
    expect(frameOf("c/web-ab.webp")).toBeNull();
    expect(frameOf("c/web-ab-f900-20-10-950.webp")).toBeNull();
  });
  it("keeps a frame that reaches into the white margin, and no further", async () => {
    const { frameOf, framedPath } = await import("./label-image");
    const path = framedPath("c/w1-1733.webp", { left: -150, top: 0, right: 1150, bottom: 1000 });
    expect(path).toBe("c/w1-1733-f-150-0-1150-1000.webp");
    expect(frameOf(path)).toEqual({ left: -150, top: 0, right: 1150, bottom: 1000 });
    expect(framedPath(path, { left: -1900, top: -5, right: 2500, bottom: 900 })).toBe("c/w1-1733-f-1000--5-2000-900.webp");
    expect(frameOf("c/w1-f-1100-0-1000-1000.webp")).toBeNull();
    expect(frameOf("c/w1-f0-0-2100-1000.webp")).toBeNull();
  });
  it("places a box inside a cut back in the original", async () => {
    const { composeFrame } = await import("./label-image");
    expect(composeFrame({ left: 100, top: 200, right: 600, bottom: 700 }, { left: 0, top: 500, right: 1000, bottom: 1000 })).toEqual({ left: 100, top: 450, right: 600, bottom: 700 });
  });
});

describe("frameRect", () => {
  it("is the frame's pixels, also past the photo's edge (white there)", () => {
    expect(frameRect(400, 1000, { left: -200, top: 0, right: 1200, bottom: 1000 })).toEqual({ left: -80, top: 0, width: 560, height: 1000 });
    expect(frameRect(1000, 1000, { left: 100, top: 200, right: 600, bottom: 700 })).toEqual({ left: 100, top: 200, width: 500, height: 500 });
  });
  it("refuses a frame upside down", () => {
    expect(frameRect(100, 100, { left: 600, top: 0, right: 500, bottom: 100 })).toBeNull();
  });
});

describe("sheetPad", () => {
  it("gives a tall label room for white sides, enough for the thumbnail's shape", () => {
    // 360 × 1000: framed whole at 3:4 it is 750 wide, so 195 of white each side = 542 thousandths.
    const pad = sheetPad(360, 1000);
    expect(pad.x).toBe(592);
    expect(pad.y).toBe(100);
    expect(1000 + 2 * pad.x).toBeGreaterThanOrEqual(((1000 * 3) / 4 / 360) * 1000);
  });
  it("gives a wide label room above and below, at least 10% everywhere, at most a whole photo", () => {
    expect(sheetPad(1000, 500).y).toBe(883);
    expect(sheetPad(300, 400)).toEqual({ x: 100, y: 100 });
    expect(sheetPad(100, 1000).x).toBe(1000);
    expect(sheetPad(0, 0)).toEqual({ x: 100, y: 100 });
  });
});
