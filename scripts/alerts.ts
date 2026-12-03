/**
 * Alert job, middle step (.github/workflows/alerts.yml): reads the database
 * snapshot, writes the alerts that are due to a JSON file for the mail step.
 * The repo is public, so the log shows a count only, never names.
 *
 *   node --experimental-strip-types scripts/alerts.ts snapshot.json due.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dueAlerts, type AlertSnapshot } from "../src/lib/alerts.ts";

const [snapshotFile, dueFile] = process.argv.slice(2);
const snapshot = JSON.parse(readFileSync(snapshotFile, "utf8")) as AlertSnapshot;
const due = dueAlerts(snapshot, new Date(), "https://the-wine-cellar-app.vercel.app");
writeFileSync(dueFile, JSON.stringify(due));
console.log(`${due.length} alert(s) due`);
