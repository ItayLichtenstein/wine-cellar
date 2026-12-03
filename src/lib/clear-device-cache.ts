/**
 * On sign-out: the browser drops what it cached for this site (the label
 * thumbnails, row 94), so the next person on a shared phone starts clean.
 * A failure never blocks signing out.
 */
export async function clearDeviceCache(): Promise<void> {
  await fetch("/api/clear-cache", { method: "POST" }).catch(() => {});
}
