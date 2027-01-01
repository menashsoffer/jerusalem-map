export interface Pace {
  /** Sharpness, up to 1. Goes first, in steps of at most 0.1. */
  readonly scale: number;
  /** Far details, 2 is everything. Goes only when sharpness is at its lowest. */
  readonly detail: 0 | 1 | 2;
  /** After every picture. `now` in milliseconds. Returns true when something changed. */
  frame(tookMs: number, now: number, isBuilding: boolean): boolean;
}

/**
 * Gives up sharpness and then far details while pictures take longer than about 1.2 times `targetMs`, and brings them back later.
 * `lowest`: the least sharpness, so that one point of the picture is never larger than one point of the page.
 */
export const createPace = (targetMs: number, lowest = 0.5): Pace => {
  let scale = 1;
  let detail: 0 | 1 | 2 = 2;
  let slow = 0, fast = 0, lastChange = -1e12, raisedAt = -1e12, holdUntil = 0, cap = 1;

  return {
    get scale() { return scale; },
    get detail() { return detail; },
    frame: (tookMs: number, now: number, isBuilding: boolean): boolean => {
      // Building a new area, and a map that stood still, are not a slow device.
      if (isBuilding || tookMs > 400) return false;
      if (tookMs > targetMs * 1.18) { slow += 1; fast = 0; }
      else if (tookMs <= targetMs) { fast += 1; slow = Math.max(0, slow - 1); }
      else { slow = Math.max(0, slow - 1); fast = 0; }
      if (now - lastChange < 1200) return false;

      if (slow >= 10) {
        slow = 0;
        // A raise that did not hold: stay down for a few minutes.
        if (now - raisedAt < 8000) { cap = scale; holdUntil = now + 180000; }
        if (scale > lowest) { scale = Math.max(lowest, Math.round((scale - 0.1) * 10) / 10); lastChange = now; return true; }
        if (detail > 0) { detail = (detail - 1) as 0 | 1; lastChange = now; return true; }
        return false;
      }

      if (fast >= 90 && now >= holdUntil) {
        fast = 0;
        if (detail < 2) { detail = (detail + 1) as 1 | 2; raisedAt = now; lastChange = now; return true; }
        if (scale < Math.min(1, cap) - 0.001) { scale = Math.min(1, Math.round((scale + 0.1) * 10) / 10); raisedAt = now; lastChange = now; return true; }
      }
      return false;
    },
  };
};
