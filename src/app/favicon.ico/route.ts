import { appIcon } from "@/lib/app-icon";

/**
 * Browsers ask for /favicon.ico on their own, and some remember the old one
 * per site. Answering it with the app icon (a PNG, which every browser takes
 * at this address) replaces the scaffold's Next.js icon there too.
 */
export function GET() {
  const res = appIcon(64, 0.08, true);
  res.headers.set("Cache-Control", "public, max-age=86400");
  return res;
}
