import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { appIcon, tabIcon } from "./app-icon";

async function burgundyShare(icon: Response): Promise<number> {
  const raw = await sharp(Buffer.from(await icon.arrayBuffer())).ensureAlpha().raw().toBuffer();
  const seen = Array.from({ length: raw.length / 4 }, (_, i) => [...raw.subarray(i * 4, i * 4 + 4)]).filter((p) => p[3] > 127);
  const burgundy = seen.filter(([r, g, b]) => Math.abs(r - 0x8c) + Math.abs(g - 0x25) + Math.abs(b - 0x39) < 40);
  return burgundy.length / seen.length;
}

// Over half, Safari frames the icon in white on a dark tab bar (app-icon.tsx).
describe("the tab icon", () => {
  it("is less than half burgundy", async () => {
    expect(await burgundyShare(tabIcon())).toBeLessThan(0.48);
  });
  it("was over half with the margins that got the white frame", async () => {
    expect(await burgundyShare(appIcon(64, 0.08, true))).toBeGreaterThan(0.5);
  });
});
