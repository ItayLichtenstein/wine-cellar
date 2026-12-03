/**
 * Whether a downward drag on a bottom sheet should close it: a long pull,
 * or a short quick flick (like closing a sheet in any phone app).
 */
export function shouldClose(distancePx: number, durationMs: number): boolean {
  if (distancePx >= CLOSE_DISTANCE_PX) return true;
  return distancePx >= FLICK_MIN_PX && distancePx / Math.max(durationMs, 1) >= FLICK_SPEED;
}

/** Pulled this far down, the sheet closes. */
const CLOSE_DISTANCE_PX = 180;
/** A flick shorter than that still closes it if it is fast enough (pixels per millisecond). */
const FLICK_MIN_PX = 80;
const FLICK_SPEED = 1;
/** The finger must move this far down before the sheet follows it, so a tap or a small wobble does nothing. */
export const DRAG_START_PX = 12;
