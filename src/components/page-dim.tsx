"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { dimColor } from "@/lib/dim-color";

/**
 * The dimming behind an open sheet (a bottle's card, "More").
 *
 * It is part of the page, not a fixed layer, and it follows the scroll so it
 * always covers the screen (from a little above it, for the bounce at the
 * top, down to its bottom edge, so it never makes the page longer). iPhone
 * Safari shows the page blurred under its status bar, and so the bar shows
 * the dimmed page too. A fixed layer at the top made Safari paint the bar
 * one solid colour instead (rows 135-143, the user's screenshots and video).
 *
 * Android paints its status bar in the theme colour, not from the page: it
 * stayed bright burgundy (user's screenshots), so the theme colour dims too.
 * A sheet only opens on a tap, so this never renders on the server.
 */
export function PageDim() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ABOVE = 200; // px over the top of the screen: the rubber band at the top (also in globals.css, .page-dim)
    const place = () => {
      el.style.top = `${window.scrollY - ABOVE}px`;
      el.style.height = `${window.innerHeight + ABOVE}px`;
    };
    place();
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, []);

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const before = meta.content;
    meta.content = dimColor(before);
    return () => {
      meta.content = before;
    };
  }, []);

  return createPortal(<div ref={ref} className="page-dim" aria-hidden="true" />, document.body);
}
