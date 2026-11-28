"use client";

import { useSyncExternalStore } from "react";

/**
 * Something on the main screen that can be closed until the next visit:
 * sessionStorage, so opening the app again brings it back.
 */
const EVENT = "closed-this-visit";

function read(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

export function useClosedThisVisit(key: string): [boolean, () => void] {
  const closed = useSyncExternalStore(subscribe, () => read(key), () => false);
  function close() {
    try {
      sessionStorage.setItem(key, "1");
    } catch {
      // Private mode: hidden until the page is reloaded.
    }
    window.dispatchEvent(new Event(EVENT));
  }
  return [closed, close];
}
