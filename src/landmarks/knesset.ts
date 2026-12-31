import { ShapeUtils, Vector2 } from "three";
import type { Building } from "../data/cityData";
import type { Block, Mason, Opening, Rgb, Spot } from "./mason";
import { areaOf } from "./mason";
import { bandAround, rectangle, sidesOf, wallsAround } from "./shapes";

/**
 * The Knesset. "Along" runs east on the front, "out" runs south, into the building. The plan is the mapped outline, which follows the edge of the roof.
 * Heights and the ten columns of the front were measured in open photos, see docs/landmarks.md.
 */
const CONCRETE: Rgb = [0.79, 0.77, 0.72], PALE: Rgb = [0.86, 0.84, 0.79], STONE: Rgb = [0.92, 0.76, 0.58], TERRACE: Rgb = [0.74, 0.7, 0.62], STEEL: Rgb = [0.72, 0.73, 0.74], BLUE: Rgb = [0.02, 0.1, 0.45], WHITE: Rgb = [0.86, 0.87, 0.88];

/** The edge of the roof, and how far behind it the columns and the wall stand. */
const ROOF: Block = [-28.3, 34, -0.6, 64], OVERHANG = 4.5;
const SOFFIT = 9.1, WALL_TOP = 7.3;
export const KNESSET_TOP = 11.5;
const COLUMNS_FRONT = 10, COLUMNS_SIDE = 10;
/** Lower wings under a terrace that lies at the level of the entrance: west and south of the hall. */
const WEST: readonly Spot[] = [[-49, 13.2], [-28.3, 13], [-28.3, 64], [34, 64], [34.8, 82.2], [-55.9, 84], [-57, 26.7], [-48.7, 26.5]];
/** Feet of the three flagpoles on the plaza. */
const FLAGS: readonly Spot[] = [[-3.2, -13], [-2, -14.6], [-0.8, -16.2]];
/** What stands outside the mapped outline: the flagpoles, and the corner of the plinth where the outline is cut off. */
export const KNESSET_SOLID: readonly Block[] = [...FLAGS.map(([a, b]): Block => [a - 0.12, a + 0.12, b - 0.12, b + 0.12]), [28, 32.8, 0.6, 4]];
const inset = ([a0, a1, b0, b1]: Block, by: number): Block => [a0 + by, a1 - by, b0 + by, b1 - by];

export function buildKnesset(mason: Mason, groundAt: (along: number, out: number) => number, isFine: boolean): void {
  const hall = inset(ROOF, OVERHANG), wall = rectangle(hall), floor = Math.min(...rectangle(ROOF).map(([a, b]) => groundAt(a, b))) - 1;
  // Where the ground falls away, the hall stands on a plinth of the same stone.
  const plinth = rectangle(inset(ROOF, 1.2));
  wallsAround(mason, "rough", STONE, plinth, floor, 0);
  mason.floor("trim", TERRACE, plinth, 0);

  const bays = (side: { from: Spot; to: Spot; length: number }): number[] => {
    const count = (Math.abs(side.from[0] - side.to[0]) > 1 ? COLUMNS_FRONT : COLUMNS_SIDE) - 1;
    return Array.from({ length: count }, (_, i) => (side.length * i) / count).concat(side.length);
  };
  for (const side of sidesOf(wall)) {
    const stops = bays(side), isFront = side.from[1] < 5 && side.to[1] < 5, at = (along: number, away = 0): Spot => {
      const [ua, ub] = [(side.to[0] - side.from[0]) / side.length, (side.to[1] - side.from[1]) / side.length], out: Spot = [side.outer[0] - (side.from[0] + side.to[0]) / 2, side.outer[1] - (side.from[1] + side.to[1]) / 2], size = Math.hypot(...out);
      return [side.from[0] + ua * along + (out[0] / size) * away, side.from[1] + ub * along + (out[1] / size) * away];
    };
    const slits = stops.slice(1).flatMap((stop, i): Opening[] => [0.28, 0.72].flatMap((share) => [0.9, 4.2].map((sill) => ({ at: stops[i] + (stop - stops[i]) * share, sill, wide: 0.3, tall: 2, deep: 0.35, hasSill: false }))));
    // The doors are under the canopy, left of the middle as one comes in.
    const doors: Opening[] = isFront ? [2.4, 8.4, 14.4].map((shift) => ({ at: Math.abs(0.8 + shift - side.from[0]), sill: 0.03, wide: 5, tall: 2.32, deep: 0.9, fill: "dark", hasSill: false })) : [];
    const isOverDoor = ({ at: middle, sill }: Opening): boolean => sill < 2 && doors.some((door) => Math.abs(door.at - middle) < 3);
    mason.wall("ashlar", STONE, side.from, side.to, side.outer, -0.05, WALL_TOP, [...slits.filter((slit) => !isOverDoor(slit)), ...doors], [0.66, 0.54, 0.41]);
    // A band of glass under the roof lets the slab float.
    mason.wall("glass", [1, 1, 1], at(0, -0.5), at(side.length, -0.5), side.outer, WALL_TOP, SOFFIT);
    for (const [i, stop] of stops.entries()) {
      if (isFine && i > 0) for (let bar = 1; bar < 4; bar++) {
        const middle = at(stops[i - 1] + ((stop - stops[i - 1]) * bar) / 4, -0.46);
        mason.box("metal", PALE, middle[0] - 0.05, middle[0] + 0.05, middle[1] - 0.05, middle[1] + 0.05, WALL_TOP, SOFFIT);
      }
      column(mason, at(stop, 0), at(stop, 1), at(1, 0), at(0, 0));
    }
  }
  mason.floor("trim", STONE, wall, WALL_TOP);

  // The roof: a lower slab, a shadow gap, and the wide upper edge that leans outwards.
  const slab = rectangle(inset(ROOF, 1.7));
  mason.floor("trim", PALE, slab, SOFFIT, false);
  bandAround(mason, "trim", CONCRETE, slab, [[0, SOFFIT], [0.1, SOFFIT + 0.62], [0.95, SOFFIT + 0.66], [1.02, SOFFIT + 0.9], [1.7, KNESSET_TOP], [1.35, KNESSET_TOP], [1.35, KNESSET_TOP - 0.35]]);
  mason.floor("trim", [0.68, 0.66, 0.6], rectangle(inset(ROOF, 0.3)), KNESSET_TOP - 0.36);
  // The raised roof over the plenum and its dome, from an aerial photo. Machines around it are an estimate.
  const raised: Block = [-9, 15, 20, 43];
  mason.prism("trim", CONCRETE, rectangle(raised), KNESSET_TOP - 0.4, KNESSET_TOP + 1.9);
  mason.prism("trim", PALE, rectangle(inset(raised, 4.5)), KNESSET_TOP + 1.8, KNESSET_TOP + 2.8);
  mason.dome("trim", PALE, [3, 31.5], KNESSET_TOP + 2.7, 5.6, 1.7);
  for (const [a, b, wide] of [[-19, 12, 4], [22, 14, 5], [24, 48, 6], [-20, 50, 5], [2, 53, 7]]) mason.box("trim", CONCRETE, a, a + wide, b, b + 3.4, KNESSET_TOP - 0.36, KNESSET_TOP + 1.3);

  // The canopy over the entrance.
  mason.box("trim", PALE, 0.5, 18.3, -0.6, 4.2, 2.45, 3.1);
  for (const at of [3.3, 9.3, 15.3]) mason.box("metal", [0.24, 0.17, 0.1], at - 2.3, at + 2.3, 4.5, 4.62, 0, 2.3);

  const terrace = Math.min(...WEST.map(([a, b]) => groundAt(a, b))) - 1;
  wallsAround(mason, "ashlar", STONE, WEST, terrace, -0.4, ({ from, to, length }) => {
    const [middle, outward] = [(from[1] + to[1]) / 2, Math.abs(from[1] - to[1]) < Math.abs(from[0] - to[0]) ? 1 : 0];
    if (length < 9 || (outward && middle < 70 && from[0] > -29)) return [];
    const count = Math.floor((length - 2) / 4.2), level = (share: number): number => groundAt(from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share);
    return [-2.7, -5.9].flatMap((sill) => Array.from({ length: count }, (_, i): Opening => ({ at: (length * (i + 0.5)) / count, sill, wide: 3, tall: 1.5, deep: 0.3, hasSill: false })).filter(({ at }) => level(at / length) < sill - 0.6));
  }, CONCRETE);
  mason.floor("trim", TERRACE, WEST, -0.4);
  bandAround(mason, "trim", CONCRETE, WEST, [[0, -0.9], [0.18, -0.85], [0.18, 0.55], [-0.15, 0.55], [-0.15, -0.4]]);

  // Three flags stand on the plaza.
  for (const foot of FLAGS) flag(mason, foot, groundAt(...foot));
}

/** One column: as wide as it is deep at the foot, and deeper towards the roof that it carries. */
function column(mason: Mason, foot: Spot, front: Spot, next: Spot, first: Spot): void {
  const along: Spot = [next[0] - first[0], next[1] - first[1]], out: Spot = [front[0] - foot[0], front[1] - foot[1]], half = 0.45;
  const at = (side: number, away: number, up: number): [number, number, number] => [foot[0] + along[0] * side * half + out[0] * away, up, foot[1] + along[1] * side * half + out[1] * away];
  const profile = [[0, 1.15], [5.4, 1.15], [SOFFIT, 2.15]];
  for (let i = 0; i + 1 < profile.length; i++) {
    const [[low, near], [high, far]] = [profile[i], profile[i + 1]];
    mason.face("trim", CONCRETE, [at(-1, near, low), at(1, near, low), at(1, far, high), at(-1, far, high)], [out[0], (near - far) / (high - low), out[1]]);
    for (const side of [-1, 1]) mason.face("trim", CONCRETE, [at(side, 0, low), at(side, near, low), at(side, far, high), at(side, 0, high)], [along[0] * side, 0, along[1] * side]);
  }
}

function flag(mason: Mason, foot: Spot, ground: number): void {
  const top = ground + 17;
  mason.turned("metal", STEEL, foot, [[0.12, ground - 0.5], [0.06, top], [0, top + 0.1]], 6);
  const cloth = (from: number, to: number, low: number, high: number, tint: Rgb): void => {
    for (const side of [-1, 1]) mason.face("metal", tint, [[foot[0] + from, low, foot[1] + 0.03 * side], [foot[0] + to, low, foot[1] + 0.03 * side], [foot[0] + to, high, foot[1] + 0.03 * side], [foot[0] + from, high, foot[1] + 0.03 * side]], [0, 0, side]);
  };
  // White, a blue stripe near each edge, and the star between them.
  for (const [low, high, tint] of [[0, 0.3, WHITE], [0.3, 0.62, BLUE], [0.62, 1.78, WHITE], [1.78, 2.1, BLUE], [2.1, 2.4, WHITE]] as const) cloth(0.08, 3.4, top - 2.6 + low, top - 2.6 + high, tint);
  for (const side of [-1, 1]) for (const turn of [0, Math.PI]) {
    mason.face("metal", BLUE, [0, 1, 2].map((i) => [foot[0] + 1.74 + Math.sin(turn + (i * Math.PI * 2) / 3) * 0.42, top - 1.4 + Math.cos(turn + (i * Math.PI * 2) / 3) * 0.42, foot[1] + 0.045 * side]), [0, 0, side]);
  }
}


const STOREY_M = 3.5;

/** The office wings, in city metres. Their outlines are mapped; the bands of windows and the heights are an estimate. */
export function buildOffices(mason: Mason, { ring, holes, base, ground, height }: Building): void {
  const spots = (line: Float32Array): Spot[] => Array.from({ length: line.length / 2 }, (_, i): Spot => [line[i * 2], line[i * 2 + 1]]), top = ground + height, floors = Math.floor((top - base) / STOREY_M);
  const outer = spots(ring), yards = holes.map(spots);
  for (const [line, isYard] of [[outer, false] as const, ...yards.map((yard) => [yard, true] as const)]) {
    for (const { from, to, outer: front, length } of sidesOf(line)) {
      const behind: Spot = [from[0] + to[0] - front[0], from[1] + to[1] - front[1]];
      const bands: Opening[] = length < 5 ? [] : Array.from({ length: floors }, (_, i) => ({ at: length / 2, sill: top - (i + 1) * STOREY_M + 0.6, wide: length - 2.4, tall: 1.5, deep: 0.3, hasSill: false }));
      mason.wall("ashlar", STONE, from, to, isYard ? behind : front, base - 1, top, bands, CONCRETE);
    }
    mason.moulding("trim", CONCRETE, line, true, (areaOf(line) < 0) !== isYard, [[0, top - 0.5], [0.16, top - 0.45], [0.16, top], [-0.3, top], [-0.3, top - 0.8]]);
  }
  const contour = outer.map(([x, z]) => new Vector2(x, z)), inner = yards.map((yard) => yard.map(([x, z]) => new Vector2(x, z))), triangles = ShapeUtils.triangulateShape(contour, inner);
  mason.face("trim", [0.68, 0.66, 0.6], [contour, ...inner].flat().map(({ x, y }): [number, number, number] => [x, top - 0.8, y]), [0, 1, 0], triangles);
}
