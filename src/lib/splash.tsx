import { ImageResponse } from "next/og";
import { ART_URL } from "@/lib/app-icon";

/**
 * iPhone launch screens: what iOS shows while the installed app starts,
 * instead of a black screen. iOS picks one only if its size matches the
 * phone exactly, so each portrait size is listed with its media query.
 * CSS width x height, pixel ratio.
 */
export const IPHONES: Record<string, [number, number, number]> = {
  "440x956": [440, 956, 3], // 16 Pro Max, 17 Pro Max
  "402x874": [402, 874, 3], // 16 Pro, 17, 17 Pro
  "430x932": [430, 932, 3], // 14 Pro Max, 15 Plus/Pro Max, 16 Plus
  "393x852": [393, 852, 3], // 14 Pro, 15, 15 Pro, 16
  "428x926": [428, 926, 3], // 12/13 Pro Max, 14 Plus
  "390x844": [390, 844, 3], // 12, 13, 14, 16e
  "375x812": [375, 812, 3], // X, XS, 11 Pro, 12/13 mini
  "414x896": [414, 896, 2], // XR, 11
  "375x667": [375, 667, 2], // SE, 8
};

export function splashLinks(): { url: string; media: string }[] {
  return Object.entries(IPHONES).map(([key, [w, h, r]]) => ({
    url: `/splash/${key}`,
    media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
  }));
}

/** The app icon's drawing in the middle of the burgundy, with the app name under it. */
export function splash(key: string): ImageResponse | null {
  const device = IPHONES[key];
  if (!device) return null;
  const [w, h, r] = device;
  const art = Math.round(w * r * 0.42);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#8c2539" }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={ART_URL} width={art} height={art} />
        <div style={{ marginTop: Math.round(art * 0.06), fontSize: Math.round(w * r * 0.075), color: "#f1e7dc", letterSpacing: 1 }}>Wine Cellar</div>
      </div>
    ),
    { width: w * r, height: h * r },
  );
}
