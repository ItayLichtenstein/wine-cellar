// Runs one local image file through processImage (as the server would), for checking.
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { fridgePreview, processImage } from "../../src/lib/web-image";
const [file, out, crop] = process.argv.slice(2);
let buf = readFileSync(file);
if (crop) { const [left, top, width, height] = crop.split(",").map(Number); buf = await sharp(buf).extract({ left, top, width, height }).png().toBuffer(); }
const img = await processImage(buf);
if (!img.ok) { console.log(img.reason); process.exit(0); }
await sharp(img.webp).png().toFile(out + ".png");
writeFileSync(out + "-fridge.jpg", Buffer.from((await fridgePreview(img.webp))!, "base64"));
console.log("ok", img.width);
