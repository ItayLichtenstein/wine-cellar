// Each wine with all its links, tried in order as set_label_photo does now:
// how many wines end up with a checked photo? npm run label-eval:several
import { readFileSync } from "node:fs";
import { fetchLabelImage } from "../../src/lib/web-image";
import { checkLabel } from "../../src/lib/label-check";
import { LINKS, PHOTO_LINKS } from "./links";
for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = /^(GEMINI_API_KEY)=(.*)$/.exec(line.trim());
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const byWine = new Map<string, string[]>();
for (const { wine, url } of [...LINKS, ...PHOTO_LINKS]) byWine.set(wine, [...(byWine.get(wine) ?? []), url]);
let done = 0;
for (const [wine, links] of byWine) {
  let got = "";
  let tries = 0;
  for (const link of links.slice(0, 8)) {
    tries++;
    const img = await fetchLabelImage(link, null);
    if (!img.ok) continue;
    const v = await checkLabel(img.webp, { winery: "", name: wine });
    if (v.ok) { got = link; break; }
  }
  if (got) done++;
  console.log(`${got ? "✓" : "✗"} ${wine}: ${links.length} links${got ? `, worked on try ${tries} (${new URL(got).host})` : ""}`);
}
console.log(`\n${done}/${byWine.size} wines got a photo`);
