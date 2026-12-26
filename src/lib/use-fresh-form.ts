"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Next.js keeps a page's state after leaving it (cacheComponents), so a form
 * that was saved came back stuck on "saving…" with the last bottle still in
 * it. Give the form `key={round}` and call `saved()` when it is saved: it
 * starts over once the page is left. An unsaved form keeps what was typed.
 */
export function useFreshForm(): [number, () => void] {
  const [round, setRound] = useState(0);
  const isSaved = useRef(false);
  // The cleanup runs when the page is hidden, so the form never empties in front of the user.
  useEffect(
    () => () => {
      if (!isSaved.current) return;
      isSaved.current = false;
      setRound((r) => r + 1);
    },
    [],
  );
  return [round, () => void (isSaved.current = true)];
}
