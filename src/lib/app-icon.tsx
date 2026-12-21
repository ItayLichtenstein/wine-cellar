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
 * `rounded`: transparent corners, for a browser tab. Safari drew a square
 * icon on its own white plate, and the white showed at the corners (user,
 * 10 Dec). Home screen icons stay square: the phone rounds them itself.
 */
export function appIcon(size: number, padding = 0.12, rounded = false): ImageResponse {
  const inner = Math.round(size * (1 - padding * 2));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#8c2539", borderRadius: rounded ? "22%" : 0 }}>
        {/* A data URI drawn by the image renderer, not a page image, so next/image does not apply. */}
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={ART_URL} width={inner} height={inner} />
      </div>
    ),
    { width: size, height: size },
  );
}

/**
 * The browser tab icon: the same drawing with narrower margins (padding 0).
 * Safari puts a white plate, a little larger than the icon, behind an icon
 * when one dark colour covers more than half of it and the tab bar is dark;
 * it showed as a white frame (user, 22 Dec). With the wider margins burgundy
 * was over half. Checked with Safari's own rule on macOS 27.2;
 * app-icon.test.ts keeps burgundy under half.
 */
export function tabIcon(): ImageResponse {
  return appIcon(64, 0, true);
}
