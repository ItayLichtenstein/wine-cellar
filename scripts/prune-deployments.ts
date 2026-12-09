/**
 * Usage job, daily step (.github/workflows/usage.yml, ADR 0020): deletes old
 * Vercel deployments (which ones: src/lib/vercel-usage.ts). `--safe` also
 * skips any deployment that still has an alias, such as the live one.
 * Reads VERCEL_TOKEN, VERCEL_SCOPE and VERCEL_PROJECT (IDs, not names).
 * The repo is public: the log shows counts only.
 *
 *   node --experimental-strip-types scripts/prune-deployments.ts
 */
import { execFileSync } from "node:child_process";
import { deploymentsToDelete, type Deployment } from "../src/lib/vercel-usage.ts";

const cli = (...args: string[]) =>
  execFileSync("npx", ["--yes", "vercel@68.9.0", ...args, "--scope", process.env.VERCEL_SCOPE!], { encoding: "utf8" });

const all: Deployment[] = [];
let cursor: string | undefined;
for (let page = 0; page < 20; page++) {
  const args = ["ls", process.env.VERCEL_PROJECT!, "--json", "--limit", "100", ...(cursor ? ["--next", cursor] : [])];
  const res = JSON.parse(cli(...args)) as { deployments: Deployment[]; pagination?: { next?: number | null } };
  all.push(...res.deployments);
  cursor = res.pagination?.next ? String(res.pagination.next) : undefined;
  if (!cursor) break;
}

const old = deploymentsToDelete(all, Date.now());
console.log(`${all.length} deployment(s), ${old.length} to delete`);
for (let i = 0; i < old.length; i += 20) {
  const batch = old.slice(i, i + 20);
  cli("remove", ...batch, "--safe", ...batch.flatMap((id) => ["--confirm-name", id]));
}
