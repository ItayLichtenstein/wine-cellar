import { ImageResponse } from "next/og";
import { DRINK_STATES } from "@/lib/drink-state";

/**
 * The app icon, drawn in code (no image files to keep in sync): the
 * burgundy of the app, a step lighter than the light theme accent (#8c2539: #6d1a2a looked dark next to a bright wallpaper, and #3a0f17
 * looked dull on a home screen), and one bottle seen from the front, as in
 * the fridge, with a year badge in the "ready to drink" color (read from
 * DRINK_STATES, so the icon follows a palette change). One big bottle stays
 * clear at a 16px browser tab; a pile of three blurred into one spot there.
 * `padding` leaves the safe zone Android needs for maskable icons.
 */
export function appIcon(size: number, padding = 0.12): ImageResponse {
  const inner = size * (1 - padding * 2);
  const d = inner * 0.78; // the bottle (seen from the front, lying down)
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#8c2539" }}>
        <div
          style={{
            width: d,
            height: d,
            borderRadius: "50%",
            background: "#d9d2cb",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: `0 ${size * 0.012}px ${size * 0.03}px rgba(0,0,0,0.4)`,
          }}
        >
          <div style={{ width: d * 0.52, height: d * 0.33, borderRadius: d * 0.07, background: DRINK_STATES.now.color, border: `${Math.max(1, d * 0.02)}px solid rgba(0,0,0,0.25)` }} />
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
