// Which label files in Storage nothing uses any more (scripts/cleanup-labels.ts).
// A file is kept when a wine points to it, when a draft mentions it (an AI
// change that can still be undone, or one waiting for approval), or when it
// is newer than `minAgeDays` (an upload whose wine row is not saved yet).

export type StoredFile = { path: string; createdAt: string };

export function orphanLabels(files: StoredFile[], used: Set<string>, draftsText: string, now: Date, minAgeDays = 2): string[] {
  const cutoff = now.getTime() - minAgeDays * 24 * 60 * 60 * 1000;
  return files
    .filter((f) => !used.has(f.path))
    .filter((f) => !draftsText.includes(f.path))
    .filter((f) => new Date(f.createdAt).getTime() < cutoff)
    .map((f) => f.path);
}

/**
 * A guard against a bug or a bad read: if most files look unused, something
 * is wrong (an empty wine list, say), so delete nothing.
 */
export function looksSafe(total: number, orphans: number): boolean {
  return orphans <= 10 || orphans <= total / 2;
}
