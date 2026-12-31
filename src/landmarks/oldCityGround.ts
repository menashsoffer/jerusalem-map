import type { Terrain } from "../data/cityData";
import { isInside } from "../data/geometry";
import { groundAt } from "../scene/terrain";
import type { Spot } from "./mason";
import type { WallPlan } from "./oldCity";

/** Where the wall of the Old City and the citadel stand on the ground. oldCity.ts draws them, and people on foot keep out of them. */
export const THICK_M = 2.5;
const TOWER_CHORD_M = 24;

export const lengthOf = (a: Spot, b: Spot): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const between = (a: Spot, b: Spot, share: number): Spot => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
/** The city lies to this side when one follows a path, for paths that are given with the city on that side. */
export const inward = (a: Spot, b: Spot): Spot => { const length = lengthOf(a, b) || 1; return [(b[1] - a[1]) / length, -(b[0] - a[0]) / length]; };
export const move = (spot: Spot, by: Spot, metres: number): Spot => [spot[0] + by[0] * metres, spot[1] + by[1] * metres];

/** Towers are bulges of the line. Each gets a floor, so that nobody looks into a hollow shell. */
export function findTowers(path: readonly Spot[]): (readonly [from: number, to: number])[] {
  const towers: [number, number][] = [];
  for (let i = 0; i + 2 < path.length; i++) {
    for (let j = Math.min(i + 6, path.length - 1); j >= i + 2; j--) {
      const chord = lengthOf(path[i], path[j]);
      if (chord < 4 || chord > TOWER_CHORD_M) continue;
      const into = inward(path[i], path[j]), depths = path.slice(i + 1, j).map((spot) => -((spot[0] - path[i][0]) * into[0] + (spot[1] - path[i][1]) * into[1]));
      if (Math.min(...depths) < -0.4 || Math.max(...depths) < 2.4) continue;
      towers.push([i, j]);
      i = j - 1;
      break;
    }
  }
  return towers;
}

/** Top edge of the sloping wall that carries the gun platform west of the citadel, on the same plan. */
export const PLATFORM: readonly Spot[] = [[1010.3, 733.5], [1006.4, 762.5], [1002.5, 780.7], [997.9, 804], [996.8, 823.5], [1022.5, 826.9], [1029.4, 827.1]];

/** What the platform is closed with on the side of the citadel. */
export const PLATFORM_FLOOR: readonly Spot[] = [...PLATFORM, [1024, 822], [1006, 818], [1009, 789], [1019, 790], [1025, 744]];
/** Metres that the slope runs out for each metre down. */
export const SLOPE = 0.42;
export const platformTop = (street: number): number => street - 1.9;

type Foot = readonly [x: number, y: number, z: number];
interface SlopePiece { p: Spot; q: Spot; away: Spot; footP: Foot; footQ: Foot }

/** The sloping wall under the platform in pieces, from its top edge down to its foot in the ground. */
export function slopePieces(terrain: Terrain, street: number): readonly SlopePiece[] {
  const top = platformTop(street);
  // This path runs south and then east, so the open side is on its right.
  const right = (i: number): Spot => inward(PLATFORM[i + 1], PLATFORM[i]);
  /** Both sides of a corner lean the same way there, so that no gap opens between them. */
  const cornerAway = (i: number): Spot => {
    const [before, after] = [right(Math.max(0, i - 1)), right(Math.min(PLATFORM.length - 2, i))], sum: Spot = [before[0] + after[0], before[1] + after[1]], stretch = 2 / (sum[0] ** 2 + sum[1] ** 2);
    return [sum[0] * stretch, sum[1] * stretch];
  };
  const foot = (spot: Spot, lean: Spot): Foot => {
    const deep = Math.max(0.4, top - groundAt(terrain, spot[0] + lean[0] * 3, spot[1] + lean[1] * 3) + 1.5), [x, z] = move(spot, lean, deep * SLOPE);
    return [x, top - deep, z];
  };
  return PLATFORM.slice(1).flatMap((b, i) => {
    const a = PLATFORM[i], count = Math.max(1, Math.round(lengthOf(a, b) / 9)), away = right(i);
    return Array.from({ length: count }, (_, k): SlopePiece => {
      const p = between(a, b, k / count), q = between(a, b, (k + 1) / count);
      return { p, q, away, footP: foot(p, k === 0 ? cornerAway(i) : away), footQ: foot(q, k === count - 1 ? cornerAway(i + 1) : away) };
    });
  });
}

export const isNearEdge = (a: Spot, b: Spot, x: number, z: number, reach: number): boolean => {
  if (x < Math.min(a[0], b[0]) - reach || x > Math.max(a[0], b[0]) + reach || z < Math.min(a[1], b[1]) - reach || z > Math.max(a[1], b[1]) + reach) return false;
  const length = lengthOf(a, b) || 1, at = Math.min(length, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / length));
  return Math.hypot(a[0] + ((b[0] - a[0]) / length) * at - x, a[1] + ((b[1] - a[1]) / length) * at - z) < reach;
};

/** Tells where someone on foot meets the wall, one of its towers, the tower of Jaffa Gate or the platform of the citadel. The passages stay open. */
export function createWallFinder(plan: WallPlan, terrain: Terrain): (x: number, z: number, margin?: number) => boolean {
  const paths = plan.paths.map(({ spots }) => spots), { jaffaGate } = plan;
  const pieces = [...paths, ...(jaffaGate ? [[...jaffaGate, jaffaGate[0]]] : [])].flatMap((path) => path.slice(1).map((b, i) => {
    const a = path[i], into = inward(a, b);
    return { a: move(a, into, THICK_M / 2), b: move(b, into, THICK_M / 2) };
  }));
  // Towers are closed on the side of the city too. The tower of Jaffa Gate is not among them: one walks through it.
  const towers = paths.flatMap((path) => findTowers(path).map(([from, to]) => path.slice(from, to + 1)));
  const slope = jaffaGate ? slopePieces(terrain, groundAt(terrain, jaffaGate[0][0], jaffaGate[0][1])).map(({ p, q, footP, footQ }): readonly Spot[] => [p, q, [footQ[0], footQ[2]], [footP[0], footP[2]]]) : [];
  const solids = [...towers, ...slope, ...(jaffaGate ? [PLATFORM_FLOOR] : [])].map((ring) => ({ ring, flat: new Float32Array(ring.flat()) }));
  const isInPassage = (x: number, z: number, margin: number): boolean => plan.passages.some(({ x: gx, z: gz, into, wide, deep: reach }) => {
    const deep = (x - gx) * into[0] + (z - gz) * into[1], across = Math.abs((x - gx) * into[1] - (z - gz) * into[0]);
    return deep > -2 && deep < reach + 2 && across < wide / 2 - margin;
  });
  return (x, z, margin = 0) => (pieces.some(({ a, b }) => isNearEdge(a, b, x, z, THICK_M / 2 + margin))
    || solids.some(({ ring, flat }) => isInside(flat, x, z) || (margin > 0 && ring.some((a, i) => isNearEdge(a, ring[(i + 1) % ring.length], x, z, margin))))) && !isInPassage(x, z, margin);
}
