// Deletes label files that nothing uses any more, for the nightly backup
// job (docs/backup.md). Files are left behind when an AI's label photo is
// undone, when a wine with a photo is deleted, or when a delete from the
// bottle card fails halfway. The rules for what is kept are in
// src/lib/orphan-labels.ts.
//
// What is in use comes from two files the workflow writes with psql (the
// cloud project grants no table access to service_role, on purpose):
//   used.txt    one wines.label_image_path per line
//   drafts.txt  every draft's payload and undo, as text
// Storage is read and changed with plain fetch, no packages, so CI needs
// no `npm ci`. Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (CI secret only).
//
//   node --experimental-strip-types scripts/cleanup-labels.ts <used.txt> <drafts.txt> [--dry-run]

import { readFileSync } from "node:fs";
import { looksSafe, orphanLabels, type StoredFile } from "../src/lib/orphan-labels.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dryRun = process.argv.includes("--dry-run");
const [usedFile, draftsFile] = process.argv.slice(2).filter((a) => a !== "--dry-run");
if (!url || !key || !usedFile || !draftsFile) {
  console.error("Needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, used.txt and drafts.txt");
  process.exit(1);
}
const headers = { Authorization: `Bearer ${key}`, apikey: key };
const BUCKET = "labels";

type Entry = { name: string; id: string | null; created_at: string | null };

async function list(prefix: string): Promise<Entry[]> {
  const all: Entry[] = [];
  for (let offset = 0; ; offset += 1000) {
    const res = await fetch(`${url}/storage/v1/object/list/${BUCKET}`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: "name", order: "asc" } }),
    });
    if (!res.ok) throw new Error(`list ${prefix}: ${res.status}`);
    const page = (await res.json()) as Entry[];
    all.push(...page);
    if (page.length < 1000) return all;
  }
}

const files: StoredFile[] = [];
// Two levels: <cellar id>/<file>. A folder has id null.
for (const folder of await list("")) {
  if (folder.id !== null) continue;
  for (const file of await list(`${folder.name}/`)) {
    if (file.id === null || !file.created_at) continue;
    files.push({ path: `${folder.name}/${file.name}`, createdAt: file.created_at });
  }
}

const used = new Set(readFileSync(usedFile, "utf8").split("\n").filter(Boolean));
const drafts = readFileSync(draftsFile, "utf8");
const orphans = orphanLabels(files, used, drafts, new Date());

if (!looksSafe(files.length, orphans.length)) {
  console.error(`${orphans.length} of ${files.length} files look unused, which is suspicious: nothing deleted`);
  process.exit(1);
}
if (dryRun || orphans.length === 0) {
  console.log(`label cleanup: ${orphans.length} unused of ${files.length}${dryRun ? " (dry run, nothing deleted)" : ""}`);
  process.exit(0);
}
for (let i = 0; i < orphans.length; i += 100) {
  const res = await fetch(`${url}/storage/v1/object/${BUCKET}`, {
    method: "DELETE",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: orphans.slice(i, i + 100) }),
  });
  if (!res.ok) throw new Error(`delete: ${res.status}`);
}
console.log(`label cleanup: ${orphans.length} unused of ${files.length} deleted`);
