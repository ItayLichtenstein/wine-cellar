// Runs the server's label check (Gemini) on saved label photos:
// npm run label-eval:check <dir> "<winery>" "<name>"   (needs GEMINI_API_KEY in .env.local)
import { readdirSync, readFileSync } from "node:fs";
import { checkLabel } from "../../src/lib/label-check";
const [dir, winery, name] = process.argv.slice(2);
for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = /^(GEMINI_API_KEY|LABEL_CHECK_MODEL)=(.*)$/.exec(line.trim());
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
for (const f of readdirSync(dir).filter((f) => f.endsWith(".webp")).sort((a, b) => parseInt(a) - parseInt(b))) {
  const v = await checkLabel(readFileSync(`${dir}/${f}`), { winery, name });
  console.log(f, v.ok ? "PASS" : `REFUSED – ${v.reason}`);
}
