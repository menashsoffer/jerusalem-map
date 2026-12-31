import { EDGE_M, keepInside, type Rect } from "../data/areas";

/** The part of the map that has to fit in the picture: a box, half of its `length` along `axis` and half of its `width` across, in metres. */
export interface Look { x: number; z: number; axis: { x: number; z: number }; length: number; width: number }

export interface Screen { width: number; height: number; /** Where the free part of the picture ends, in pixels from the top. */ cardTop: number }

/** Matches the camera in world.ts and the shift of the picture on a phone in view.ts. */
const HALF_ANGLE = (21 * Math.PI) / 180;
const CENTRE_SHARE = 0.31;
/** The search box, the line about the buses and the credits lie above this. A short screen has no room to clear all of them. */
const TOP = { px: 150, share: 0.17 };
const PIN_PX = 26;
const SIDE_PX = 48;
/** The eye looks down at this angle. The same as in flyTo in view.ts. */
const DOWN = { sin: 0.6, cos: 0.8 };
const NEAREST_M = 230;
const FARTHEST_M = 2100;

/** Wider than this, the panel stands beside the map and not under it. Both match styles.css. */
const PHONE_WIDTH_PX = 820;
const PANEL_WIDTH_PX = 386;

const isPhoneLayout = (width: number): boolean => width <= PHONE_WIDTH_PX;
/** On a phone, and on a tablet held upright, the eye looks along `axis`, so that the long side runs into the picture. */
export const looksAlong = ({ width, height }: Pick<Screen, "width" | "height">): boolean => isPhoneLayout(width) || width < height;

/** How far the eye has to be. On a computer it may look from any side, so there the whole diagonal has to fit. */
/** `nearest`: how close the eye may come to something small. */
export function fitDistance(look: Look, screen: Screen, nearest = NEAREST_M): number {
  const { width, height, cardTop } = screen, pixels = height / 2 / Math.tan(HALF_ANGLE);
  const limit = (away: number): number => Math.min(FARTHEST_M, Math.max(nearest, away));
  if (!isPhoneLayout(width)) {
    const half = Math.hypot(look.length, look.width), across = looksAlong(screen) ? look.width : half, side = Math.max(80, (width - PANEL_WIDTH_PX) / 2 - SIDE_PX), below = Math.max(80, height / 2 - PIN_PX * 2);
    return limit(Math.max((across * pixels) / side + half * DOWN.cos, half * ((pixels * DOWN.sin) / below + DOWN.cos)));
  }
  const centre = height * CENTRE_SHARE;
  const below = Math.max(40, cardTop - PIN_PX - centre), above = Math.max(40, centre - PIN_PX - Math.min(TOP.px, height * TOP.share)), side = Math.max(40, width / 2 - SIDE_PX);
  return limit(Math.max(
    look.length * ((pixels * DOWN.sin) / below + DOWN.cos), look.length * ((pixels * DOWN.sin) / above - DOWN.cos),
    (look.width * pixels) / side + look.length * DOWN.cos,
  ));
}

export interface Picture { x: number; z: number; distance: number; axis: { x: number; z: number } }

/** Where to look, and from how far, so that all these points are in the picture. The eye looks along `axis`. */
export function pictureOf(points: readonly { x: number; z: number }[], axis: { x: number; z: number }, grounds: readonly Rect[], screen: Screen, nearest = NEAREST_M): Picture {
  const long = Math.hypot(axis.x, axis.z) || 1, ax = axis.x / long, az = axis.z / long;
  const along = points.map(({ x, z }) => x * ax + z * az), across = points.map(({ x, z }) => z * ax - x * az);
  const middle = (all: readonly number[]): number => (Math.min(...all) + Math.max(...all)) / 2, a = middle(along), c = middle(across);
  // Near the edge of the map the eye cannot look at the middle of the points, so they are measured from where it does look.
  const focus = keepInside(grounds, a * ax - c * az, a * az + c * ax, EDGE_M), fa = focus.x * ax + focus.z * az, fc = focus.z * ax - focus.x * az;
  const reach = (all: readonly number[], from: number): number => Math.max(...all.map((one) => Math.abs(one - from)));
  return { ...focus, axis: { x: ax, z: az }, distance: fitDistance({ ...focus, axis: { x: ax, z: az }, length: reach(along, fa), width: reach(across, fc) }, screen, nearest) };
}
