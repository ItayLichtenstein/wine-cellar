// Runs every test link through the same code the server uses for an AI's
// label photo, and writes one contact sheet to look at: per link, the photo
// as the bottle card shows it and the fridge thumbnail beside it.
// Usage: npm run label-eval [out-dir] [photos]  (photos: the image-file links)
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { fetchLabelImage, fridgePreview } from "../../src/lib/web-image";
import { LINKS, PHOTO_LINKS } from "./links";

const out = process.argv[2] ?? "label-eval-out";
const set = process.argv[3] === "photos" ? PHOTO_LINKS : LINKS;
mkdirSync(out, { recursive: true });
const H = 260;
const tiles: Buffer[] = [];
const lines: string[] = [];
for (const [i, l] of set.entries()) {
  const img = await fetchLabelImage(l.url);
  if (!img.ok) {
    lines.push(`${i + 1}. ${l.wine}: REFUSED – ${img.reason}`);
    tiles.push(await sharp({ create: { width: 200, height: H, channels: 3, background: "#d33" } }).png().toBuffer());
    continue;
  }
  writeFileSync(`${out}/${i + 1}.webp`, img.webp);
  const card = await sharp(img.webp).resize({ height: H, width: 360, fit: "inside" }).png().toBuffer();
  const fridge = Buffer.from((await fridgePreview(img.webp))!, "base64");
  const fr = await sharp(fridge).resize({ height: H }).png().toBuffer();
  const cw = (await sharp(card).metadata()).width!;
  const fw = (await sharp(fr).metadata()).width!;
  tiles.push(
    await sharp({ create: { width: cw + fw + 10, height: H, channels: 3, background: "#888" } })
      .composite([{ input: card, left: 0, top: 0 }, { input: fr, left: cw + 10, top: 0 }])
      .png()
      .toBuffer(),
  );
  lines.push(`${i + 1}. ${l.wine}: saved, label ${img.width}px wide`);
}
// One sheet: rows of 4 tiles, numbered by order (see the printed list).
const rows: Buffer[] = [];
for (let r = 0; r < tiles.length; r += 4) {
  const row = tiles.slice(r, r + 4);
  const widths = await Promise.all(row.map(async (t) => (await sharp(t).metadata()).width!));
  let x = 0;
  const comp = row.map((t, k) => { const c = { input: t, left: x, top: 0 }; x += widths[k] + 30; return c; });
  rows.push(await sharp({ create: { width: x, height: H, channels: 3, background: "#fff" } }).composite(comp).png().toBuffer());
}
const W = Math.max(...(await Promise.all(rows.map(async (r) => (await sharp(r).metadata()).width!))));
await sharp({ create: { width: W, height: rows.length * (H + 30), channels: 3, background: "#fff" } })
  .composite(rows.map((r, k) => ({ input: r, left: 0, top: k * (H + 30) })))
  .png()
  .toFile(`${out}/sheet.png`);
console.log(lines.join("\n"));
console.log(`sheet: ${out}/sheet.png`);
