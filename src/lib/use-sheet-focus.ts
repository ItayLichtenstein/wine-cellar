"use client";

import { useEffect, type RefObject } from "react";

const CONTROLS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';

/**
 * Moves the keyboard (and a screen reader) into a sheet when it opens, keeps
 * Tab inside it, and goes back to what opened it when it closes. Only for
 * sheets that are plain elements: a <dialog> does this by itself.
 */
export function useSheetFocus(ref: RefObject<HTMLElement | null>, open = true) {
  useEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return;
    const before = document.activeElement as HTMLElement | null;
    panel.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const controls = [...panel.querySelectorAll<HTMLElement>(CONTROLS)].filter((c) => c.getClientRects().length > 0);
      if (controls.length === 0) return e.preventDefault();
      const at = document.activeElement;
      const leaving = e.shiftKey ? at === controls[0] || at === panel : at === controls.at(-1);
      if (!leaving) return;
      e.preventDefault();
      (e.shiftKey ? controls.at(-1) : controls[0])?.focus();
    };
    panel.addEventListener("keydown", onKey);
    return () => {
      panel.removeEventListener("keydown", onKey);
      // Never back to a text field: on an iPhone a tap on a row leaves the search
      // box focused, and focusing it again brings the keyboard up over the list.
      if (!before?.matches("input, textarea, select")) before?.focus({ preventScroll: true });
    };
  }, [ref, open]);
}
