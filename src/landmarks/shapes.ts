import type { Block, Mason, Opening, Rgb, Skin, Spot } from "./mason";
import { areaOf, outside } from "./mason";

/** A regular many-sided outline with flat sides `wide` apart. Its first side looks along "out". */
export function manySided(middle: Spot, wide: number, sides = 8): Spot[] {
  const radius = wide / 2 / Math.cos(Math.PI / sides);
  return Array.from({ length: sides }, (_, i) => {
    const angle = Math.PI / 2 + ((i - 0.5) * Math.PI * 2) / sides;
    return [middle[0] + Math.cos(angle) * radius, middle[1] + Math.sin(angle) * radius];
  });
}

export interface Side { from: Spot; to: Spot; outer: Spot; length: number; index: number }

/** The sides of an outline, each with a spot in front of it. An open line needs `isClosed` false. */
export function sidesOf(ring: readonly Spot[], isClosed = true): Side[] {
  const isLeft = areaOf(ring) > 0;
  return ring.slice(0, isClosed ? undefined : -1).map((from, index) => {
    const to = ring[(index + 1) % ring.length];
    return { from, to, outer: outside(from, to, isLeft), length: Math.hypot(to[0] - from[0], to[1] - from[1]), index };
  });
}

/** Walls around an outline with openings of their own on each side. */
export function wallsAround(mason: Mason, skin: Skin, tint: Rgb, ring: readonly Spot[], bottom: number, top: number, openings: (side: Side) => readonly Opening[] = () => [], trim?: Rgb, isClosed = true): void {
  for (const side of sidesOf(ring, isClosed)) mason.wall(skin, tint, side.from, side.to, side.outer, bottom, top, openings(side), trim);
}

/** Runs a moulding around an outline, on its outer side whichever way it turns. */
export function bandAround(mason: Mason, skin: Skin, tint: Rgb, ring: readonly Spot[], profile: readonly (readonly [number, number])[], isClosed = true): void {
  mason.moulding(skin, tint, ring, isClosed, areaOf(ring) < 0, profile);
}

export const rectangle = ([a0, a1, b0, b1]: Block): Spot[] => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];
