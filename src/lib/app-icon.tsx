import { ImageResponse } from "next/og";

// A wine bottle lying on a wooden shelf inside a black fridge, on the
// burgundy of the app (#8c2539, a step lighter than the light theme accent:
// darker looked dull on a home screen). Drawn on a 100x100 grid. The bottle
// is a standing bottle turned 90°, so its neck points to the side, as wine is
// kept in a real wine fridge. The shelf is the wood of the fridge screen.
const ART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="6 6 88 88">
<rect x="12" y="22" width="76" height="56" rx="7" fill="#141012"/>
<path transform="translate(100,0) rotate(90)" fill="#f1e7dc" d="M47 16h6v16c0 4 7 6 7 13v36a3 3 0 0 1-3 3H43a3 3 0 0 1-3-3V45c0-7 7-9 7-13z"/>
<rect x="14" y="66" width="72" height="5" rx="1.5" fill="#a87545"/>
</svg>`;
export const ART_URL = `data:image/svg+xml;base64,${Buffer.from(ART).toString("base64")}`;

/**
 * The app icon, drawn in code (no image files to keep in sync). Few, large
 * shapes, so it still reads as a fridge with a bottle at a 16px browser tab.
 * `padding` leaves the safe zone Android needs for maskable icons.
 */
export function appIcon(size: number, padding = 0.12): ImageResponse {
  const inner = Math.round(size * (1 - padding * 2));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#8c2539" }}>
        {/* A data URI drawn by the image renderer, not a page image, so next/image does not apply. */}
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={ART_URL} width={inner} height={inner} />
      </div>
    ),
    { width: size, height: size },
  );
}

// The tab icon: the same bottle on its shelf, larger, on a brighter red and
// without the black fridge. Safari puts a white plate, a little larger than
// the icon, behind an icon that is too close to a dark tab bar; the plate
// showed as a white frame (user, 22 Dec), and no icon can cover it. The red
// stands out from both a dark and a light tab bar (app-icon.test.ts).
export const TAB_RED = "#d4506a";
const TAB_ART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="14" fill="${TAB_RED}"/>
<path transform="translate(64,0) rotate(90)" fill="#fff6ec" d="M27 6h9v13c0 5 8 7 8 15v20a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4V34c0-8 8-10 8-15z"/>
<rect x="6" y="49" width="52" height="5" rx="2.5" fill="#6b1a2a"/>
</svg>`;

/** The browser tab icon, with transparent corners outside the rounded square. */
export function tabIcon(size: number): ImageResponse {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex" }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={`data:image/svg+xml;base64,${Buffer.from(TAB_ART).toString("base64")}`} width={size} height={size} />
      </div>
    ),
    { width: size, height: size },
  );
}
