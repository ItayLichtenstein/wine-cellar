import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { webpSize } from "./image-header";

const noise = (width: number, height: number, channels: 3 | 4) =>
  sharp({ create: { width, height, channels, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: 60 } } });

describe("webpSize", () => {
  it("reads a lossy WebP's size from its first bytes only", async () => {
    const webp = await noise(901, 1203, 3).webp({ quality: 80 }).toBuffer();
    expect(webpSize(webp.subarray(0, 64))).toEqual({ width: 901, height: 1203 });
  });
  it("reads a lossless WebP", async () => {
    const webp = await noise(321, 455, 3).webp({ lossless: true }).toBuffer();
    expect(webpSize(webp.subarray(0, 64))).toEqual({ width: 321, height: 455 });
  });
  it("reads an extended WebP (with transparency)", async () => {
    const webp = await noise(640, 480, 4).webp({ quality: 80, alphaQuality: 50 }).toBuffer();
    expect(webpSize(webp.subarray(0, 64))).toEqual({ width: 640, height: 480 });
  });
  it("is null for anything that is not a WebP", async () => {
    const jpeg = await noise(100, 100, 3).jpeg().toBuffer();
    expect(webpSize(jpeg)).toBeNull();
    expect(webpSize(new Uint8Array(10))).toBeNull();
  });
});
