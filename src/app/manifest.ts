import type { MetadataRoute } from "next";
import { getEnglishSite } from "@/i18n/server";

/**
 * Lets the site be installed as an app (spec: PWA only, no app stores):
 * its own icon on the home screen, full screen, the burgundy theme.
 * No service worker yet, so nothing (and certainly no user data) is cached.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const english = await getEnglishSite();
  return {
    name: "Wine Cellar",
    short_name: "Wine Cellar",
    description: english ? "Helps you decide which bottle to open tonight" : "עוזר לך להחליט איזה בקבוק פותחים הערב",
    lang: english ? "en" : "he",
    dir: english ? "ltr" : "rtl",
    start_url: "/",
    display: "standalone",
    // The launch screen color (Android, and newer iPhones that draw it from the manifest):
    // the icon's burgundy, not near-black, so a slow start does not look like a blank screen.
    background_color: "#8c2539",
    theme_color: "#2a0b12",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
