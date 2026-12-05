"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { dimColor } from "@/lib/dim-color";

/**
 * Dims the strip under the iPhone's status bar while a sheet (a bottle's card, "More") is open.
 *
 * The sheet's own fixed layer starts below the top of the screen: Safari on
 * iOS 26 paints the status bar solid in the colour of a fixed layer that
 * touches the top (row 136). So the strip is dimmed by this element instead:
 * it is part of the page (absolute, not fixed, and outside the sheet's fixed
 * layer), which Safari shows through its see-through bar like any page
 * content. It follows the page's scroll, so it stays at the top of the screen.
 * It fades in and out with the card's dimming (globals.css, .top-dim).
 * A card only opens on a tap, so this never renders on the server.
 */
export function TopDim() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = () => (el.style.top = `${window.scrollY}px`);
    place();
    window.addEventListener("scroll", place, { passive: true });
    return () => window.removeEventListener("scroll", place);
  }, []);

  // Android paints the status bar in the theme colour, not from the page: it
  // stayed bright burgundy above a dimmed screen (user's screenshots). While
  // the sheet is open the theme colour is the dimmed one.
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const before = meta.content;
    meta.content = dimColor(before);
    return () => {
      meta.content = before;
    };
  }, []);

  return createPortal(<div ref={ref} className="top-dim" aria-hidden="true" />, document.body);
}
