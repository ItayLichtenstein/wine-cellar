"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { dimColor } from "@/lib/dim-color";

/**
 * The phone's status bar, dimmed with the screen while a sheet (a bottle's
 * card, "More") is open.
 *
 * iPhone (iOS 26 Safari) fills the bar with one solid colour: the background
 * colour of a fixed layer touching the top of the screen, else the page's.
 * A video showed the bar kept the page's burgundy above the dimmed screen,
 * and ended in a line (row 142). So while a sheet is open, this solid layer
 * at the top has exactly the colour the page has under the dimming, and the
 * bar takes it. It is opaque and does not fade: Safari keeps the first colour
 * it reads from a see-through or fading layer (that turned the bar solid
 * burgundy before, row 135). The sheet's own dimming layer starts below it
 * (.sheet-layer), so it is the only layer Safari reads.
 *
 * Android paints the bar in the theme colour, not from the page: it stayed
 * bright burgundy (user's screenshots), so the theme colour dims too.
 * A sheet only opens on a tap, so this never renders on the server.
 */
export function TopDim() {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const before = meta.content;
    meta.content = dimColor(before);
    return () => {
      meta.content = before;
    };
  }, []);

  const tint = dimColor(getComputedStyle(document.body).backgroundColor);
  return createPortal(<div className="top-dim" style={{ backgroundColor: tint }} aria-hidden="true" />, document.body);
}
