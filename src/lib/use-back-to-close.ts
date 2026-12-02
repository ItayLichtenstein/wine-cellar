"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * The phone's "back" (Android's back button, the back swipe) closes an open
 * sheet instead of leaving the page – on the home screen app it would close
 * the app. Opening adds a history entry; going back from it closes the sheet.
 * Returns the close to use for the sheet's own buttons: it goes back too, so
 * the entry does not stay behind. (A link inside the sheet should use the
 * plain close: going back while navigating would cancel the navigation.)
 */
export function useBackToClose(open: boolean, onClose: () => void): () => void {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    // Our marker in history.state: React's dev double effect must not add two entries.
    if (!window.history.state?.sheet) window.history.pushState({ ...window.history.state, sheet: true }, "");
    const onPop = () => closeRef.current();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open]);

  return useCallback(() => {
    if (window.history.state?.sheet) window.history.back();
    else closeRef.current();
  }, []);
}
