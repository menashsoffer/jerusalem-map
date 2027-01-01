import type { City } from "../data/cityData";
import { poseAt } from "../scene/markings";

export interface StreetView { eye: { x: number; z: number }; target: { x: number; z: number }; /** How steeply it looks up, in radians. */ pitch?: number }

const LOOK_AHEAD_M = 24;
/** A wide margin alone can miss a thin wall, so the room for the body itself is checked too. */
const BODY_M = 0.55;
const SEARCH_M = 320;
/** No lamp or tree right before the eye. */
const CLEAR_M = 9;
/** Half the crown of a street tree: the eye must not stand among its leaves. */
const CROWN_M = 2.6;
const LIVELY: Record<string, number> = { trunk: 60, primary: 60, secondary: 60, tertiary: 55, residential: 5 };

/** The place itself if there is room to stand, or else the nearest spot within a few steps. */
export function standNear(isTaken: (x: number, z: number, margin?: number) => boolean, x: number, z: number): { x: number; z: number } | null {
  for (let away = 0; away <= 4; away += 0.5) for (let turn = 0; turn < (away === 0 ? 1 : 16); turn++) {
    const angle = (turn * Math.PI) / 8, spot = { x: x + Math.cos(angle) * away, z: z + Math.sin(angle) * away };
    if (!isTaken(spot.x, spot.z, BODY_M)) return spot;
  }
  return null;
}

/** With no such street, the nearest spot with room to stand. */
function freeSpot(isTaken: (x: number, z: number, margin?: number) => boolean, focus: { x: number; z: number }): { x: number; z: number } {
  for (let away = LOOK_AHEAD_M; away < SEARCH_M; away += 3) {
    for (let turn = 0; turn < 24; turn++) {
      // Half circles to both sides, beginning south of the place.
      const angle = Math.PI / 2 + (turn % 2 === 0 ? 1 : -1) * Math.ceil(turn / 2) * (Math.PI / 12), x = focus.x + Math.cos(angle) * away, z = focus.z + Math.sin(angle) * away;
      if (![BODY_M, 1.6].some((margin) => isTaken(x, z, margin))) return { x, z };
    }
  }
  return { x: focus.x, z: focus.z + LOOK_AHEAD_M };
}

/** A point ahead on the side where one sees farthest. */
function openWay(isTaken: (x: number, z: number, margin?: number) => boolean, eye: { x: number; z: number }): { x: number; z: number } {
  let best = { x: eye.x, z: eye.z + LOOK_AHEAD_M }, farthest = -1;
  for (let side = 0; side < 16; side++) {
    const dx = Math.cos((side * Math.PI) / 8), dz = Math.sin((side * Math.PI) / 8);
    let open = 0;
    while (open < 120 && !isTaken(eye.x + dx * (open + 3), eye.z + dz * (open + 3), 0.3)) open += 3;
    if (open > farthest) { farthest = open; best = { x: eye.x + dx * LOOK_AHEAD_M, z: eye.z + dz * LOOK_AHEAD_M }; }
  }
  return best;
}

/** A place to stand on the pavement of a lively street near `focus`, looking along the street. `searchM`: how far it may be. */
export function streetView(city: City, isTaken: (x: number, z: number, margin?: number) => boolean, focus: { x: number; z: number }, searchM = SEARCH_M): StreetView {
  const isNear = (x: number, z: number): boolean => Math.hypot(x - focus.x, z - focus.z) < searchM;
  const lamps = city.street.lamps.filter(({ x, z }) => isNear(x, z)).map(({ x, z }) => [x, z] as const), trees: (readonly [number, number])[] = [];
  for (const points of [city.trees, city.street.streetTrees]) {
    for (let i = 0; i < points.length; i += 2) if (isNear(points[i], points[i + 1])) trees.push([points[i], points[i + 1]]);
  }
  let best: StreetView | null = null, bestScore = -Infinity;
  const isPressed = searchM < SEARCH_M, couldBeNear = (line: Float32Array, lengthM: number): boolean => (isPressed ? Math.hypot(line[0] - focus.x, line[1] - focus.z) < searchM + lengthM : isNear(line[0], line[1]));
  for (const { line, lengthM, width, roadClass } of city.roads) {
    if (lengthM < 45 || !LIVELY[roadClass] || !couldBeNear(line, lengthM)) continue;
    for (let share = 0.08; share < 0.7; share += 0.04) {
    const at = lengthM * share, pose = poseAt(line, at), ahead = poseAt(line, Math.min(lengthM, at + LOOK_AHEAD_M)), side = width / 2 + 0.9;
    const hasCrossing = city.street.crossings.some(({ x, z }) => {
      const forward = (x - pose.x) * pose.dx + (z - pose.z) * pose.dz;
      return forward > 9 && forward < 34 && Math.hypot(x - pose.x, z - pose.z) < 38;
    });
    if (isPressed && !isNear(pose.x, pose.z)) continue;
    const score = LIVELY[roadClass] + (hasCrossing ? 60 : 0) + Math.min(40, lengthM * 0.2) - Math.hypot(pose.x - focus.x, pose.z - focus.z);
    if (score <= bestScore) continue;
    const eye = { x: pose.x - pose.dz * side, z: pose.z + pose.dx * side };
    const isOpen = [0, 0.35, 0.7, 1].every((share) => !isTaken(eye.x + (ahead.x - eye.x) * share, eye.z + (ahead.z - eye.z) * share, 2.2));
    const isInWay = (wide: number) => ([x, z]: readonly [number, number]): boolean => {
      const ox = x - eye.x, oz = z - eye.z, forward = ox * pose.dx + oz * pose.dz;
      return forward > -wide && forward < CLEAR_M && Math.abs(oz * pose.dx - ox * pose.dz) < wide;
    };
    const isBlocked = lamps.some(isInWay(1.3)) || trees.some(isInWay(CROWN_M));
    if (!isOpen || isBlocked || isTaken(eye.x, eye.z, BODY_M)) continue;
    bestScore = score;
    best = { eye, target: { x: ahead.x - ahead.dz * side * 0.2, z: ahead.z + ahead.dx * side * 0.2 } };
    }
  }
  if (best) return best;
  const eye = freeSpot(isTaken, focus);
  return { eye, target: isPressed ? openWay(isTaken, eye) : focus };
}
