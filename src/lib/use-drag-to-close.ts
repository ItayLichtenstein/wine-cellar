"use client";

import { useCallback, useEffect, useRef } from "react";
import { DRAG_START_PX, sheetOffset, shouldClose } from "./drag-to-close";

/**
 * Lets a bottom sheet be pulled down to close, like in any phone app.
 * The drag starts only when the sheet is scrolled to the top, so scrolling
 * the card's content still works. A short pull springs back.
 * Returns a ref for the sheet's panel (the element that scrolls), and
 * dismiss(): the sheet slides down and its dark backdrop (the panel's parent)
 * fades out, then onClose runs. For a tap on the backdrop, so closing is as
 * gradual as opening.
 */
export function useDragToClose<T extends HTMLElement>(onClose: () => void, enabled = true) {
  const ref = useRef<T>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  const dismiss = useCallback(() => {
    const panel = ref.current;
    const backdrop = panel?.parentElement;
    if (backdrop?.classList.contains("sheet-closing")) return; // already on its way down
    if (!panel || !backdrop || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      close.current();
      return;
    }
    slideDown(panel);
    setTimeout(() => close.current(), CLOSE_MS);
  }, []);

  useEffect(() => {
    const panel = ref.current;
    if (!panel || !enabled) return;
    // Kept from here: a panel drawn only while open is out of the page by the
    // time of the cleanup, without its parent. The mark of closing then stayed
    // on the dialog, and nothing closed it from the second time on.
    const backdrop = panel.parentElement;
    let startY = 0;
    let startTime = 0;
    let distance = 0;
    let tracking = false;
    let dragging = false;

    const setOffset = (px: number, animate: boolean) => {
      panel.style.transition = animate ? "transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1)" : "none";
      panel.style.transform = px ? `translateY(${px}px)` : "";
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      tracking = panel.scrollTop <= 0;
      dragging = false;
      distance = 0;
      startY = e.touches[0].clientY;
      startTime = e.timeStamp;
    };

    const onMove = (e: TouchEvent) => {
      if (!tracking) return;
      const dy = e.touches[0].clientY - startY;
      // A move up (or a scroll that already started) is the content's, not ours.
      if (!dragging && (dy <= 0 || panel.scrollTop > 0)) {
        tracking = false;
        return;
      }
      // The phone already took the gesture as a scroll: leave it to the phone.
      if (!dragging && !e.cancelable) {
        tracking = false;
        return;
      }
      // Claim the gesture from the very first move, even inside the start zone.
      // Otherwise a slow pull lets iOS decide it is a scroll, and the card and
      // the scroll then fight over the finger (the card jumps back, scrolled).
      e.preventDefault();
      if (!dragging && dy < DRAG_START_PX) return; // not yet: maybe just a tap
      dragging = true;
      distance = sheetOffset(dy);
      setOffset(distance, false);
    };

    const onEnd = (e: TouchEvent) => {
      if (!dragging) return;
      tracking = dragging = false;
      if (shouldClose(distance, e.timeStamp - startTime)) {
        slideDown(panel, 180);
        setTimeout(() => close.current(), 180);
      } else {
        setOffset(0, true);
      }
    };

    panel.addEventListener("touchstart", onStart, { passive: true });
    // Not passive: preventDefault stops the scroll while the sheet follows the finger.
    panel.addEventListener("touchmove", onMove, { passive: false });
    panel.addEventListener("touchend", onEnd);
    panel.addEventListener("touchcancel", onEnd);
    return () => {
      // A sheet that stays mounted (the "More" dialog) must open in place next time.
      panel.style.transform = "";
      panel.style.transition = "";
      backdrop?.classList.remove("sheet-closing");
      panel.removeEventListener("touchstart", onStart);
      panel.removeEventListener("touchmove", onMove);
      panel.removeEventListener("touchend", onEnd);
      panel.removeEventListener("touchcancel", onEnd);
    };
  }, [enabled]);

  return { ref, dismiss };
}

/** How long closing takes: shorter than opening (500ms), as in phone apps, but still seen. */
const CLOSE_MS = 300;
/** The shadow above the panel's top edge goes out with it. */
const SHADOW_PX = 24;

/** Slides the panel below the screen and fades its backdrop (CSS: .sheet-closing). */
function slideDown(panel: HTMLElement, ms = CLOSE_MS) {
  // All the way out: on a computer the card sits in the middle of the screen,
  // so its own height is not enough. A finger may have pulled it part of the way.
  const pulled = new DOMMatrixReadOnly(getComputedStyle(panel).transform).m42;
  const top = panel.getBoundingClientRect().top - pulled;
  const distance = Math.max(panel.offsetHeight, window.innerHeight - top) + SHADOW_PX;
  panel.style.transition = `transform ${ms}ms cubic-bezier(0.4, 0, 1, 1)`;
  panel.style.transform = `translateY(${distance}px)`;
  panel.parentElement?.classList.add("sheet-closing");
}
