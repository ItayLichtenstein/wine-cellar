// The automatic cut vs the cut to the box the label check gives:
// npm run label-eval:crop <out dir> "<winery>" "<name>" <link>...
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { cropToBox, fetchLabelImage, fridgePreview } from "../../src/lib/web-image";
import { checkLabel } from "../../src/lib/label-check";
for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = /^(GEMINI_API_KEY)=(.*)$/.exec(line.trim());
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const [dir, winery, name, ...links] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
for (const [i, link] of links.entries()) {
  const img = await fetchLabelImage(link, null);
  if (!img.ok) { console.log(i, "fetch:", img.reason); continue; }
  const v = await checkLabel(img.webp, { winery, name });
  console.log(i, v.ok ? `PASS box ${JSON.stringify(v.box)}` : v.reason);
  writeFileSync(`${dir}/${i}-auto.png`, await sharp(img.webp).png().toBuffer());
  if (v.ok && v.box) {
    const cut = await cropToBox(img.webp, v.box);
    if (cut.ok) {
      writeFileSync(`${dir}/${i}-box.png`, await sharp(cut.webp).png().toBuffer());
      const f = await fridgePreview(cut.webp);
      if (f) writeFileSync(`${dir}/${i}-fridge.jpg`, Buffer.from(typeof f === "string" ? f : (f as any).jpeg ?? "", "base64"));
    }
  }
}
