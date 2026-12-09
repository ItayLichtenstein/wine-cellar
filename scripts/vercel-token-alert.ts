/**
 * Usage job (.github/workflows/usage.yml): after a failed Vercel call, reads
 * what the CLI printed and writes the token email to due.json if Vercel
 * refused the token, or an empty list if it was some other failure.
 * Exits 0 when the token was refused (the run stays green: one email a day
 * is enough), 1 otherwise (the run fails, as any passing failure should).
 *
 *   node --experimental-strip-types scripts/vercel-token-alert.ts due.json out.txt err.txt
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isTokenRefused, tokenAlert } from "../src/lib/vercel-usage.ts";

const [dueFile, ...outputs] = process.argv.slice(2);
const text = outputs.filter(existsSync).map((f) => readFileSync(f, "utf8")).join("\n");
const refused = isTokenRefused(text);
writeFileSync(dueFile, JSON.stringify(refused ? [tokenAlert(new Date())] : []));
console.log(refused ? "Vercel refused the token" : "Vercel call failed (not the token)");
process.exit(refused ? 0 : 1);
