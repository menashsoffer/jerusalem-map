import type { City, StreetLine } from "../data/cityData";
import { createRoofFinder } from "../data/roofs";
import type { SurfaceBlock } from "../data/streetData";
import { PAVEMENT_LIFT_M } from "../scene/streets";
import type { Mason, Opening, Rgb, Spot } from "./mason";
import { areaOf } from "./mason";
import { sidesOf, type Side } from "./shapes";

/**
 * Mahane Yehuda market, in city metres: "along" is east and "out" is south. The map holds one outline for the whole market and the lines
 * of its alleys. Here the alleys cut the outline into rows of low shops. The houses, their heights, stalls and signs are invented.
 */
const COVERED_STREET = "עץ חיים", OPEN_STREET = "מחנה יהודה";
/** Half the clear width between the walls. The photos show about six metres in the covered street and less in the alleys. */
const HALF_ALLEY_M = 2.3;
/** Stalls stand this far out from the wall, and people keep off them. */
export const STALL_M = 0.9;
/** People in an alley keep this close to its middle. */
const WALK_WIDTH_M = 3.2;
const LARGEST_HOUSE_M = 15, SMALLEST_PIECE_M2 = 5;
const SHOP_M = 3.3, HEADROOM_M = 2.75;
/** The roof over the covered street: height of its edge and its ridge above the pavement, and half its width. */
const EAVES_M = 5, RIDGE_M = 7.3, HALF_ROOF_M = 3.3, FRAME_M = 4, POST_OUT_M = 3.2, ROOF_END_M = 1.5;

interface Line { name: string | null; points: readonly Spot[] }
export interface House { ring: readonly Spot[]; ground: number; height: number; roof: "flat" | "tiles"; streets: readonly Side[] }
interface Frame { x: number; z: number; ux: number; uz: number }
export interface MarketPlan { houses: readonly House[]; alleys: readonly Line[]; covered: Line | null; /** Where the trusses of the roof stand, and the posts under it. Inside the outline only: beyond it are the tram and the road. */ frames: readonly Frame[]; posts: readonly Spot[]; /** Slabs for the ground inside the outline, where the map has none. */ paving: SurfaceBlock; reach: readonly [minX: number, maxX: number, minZ: number, maxZ: number] }

const crossOf = (a: Spot, b: Spot, p: Spot): number => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);

/** The part of a convex outline to the left of the line from a to b, for `sign` 1, or to its right. */
function cut(ring: readonly Spot[], a: Spot, b: Spot, sign: 1 | -1): Spot[] {
  const kept: Spot[] = [];
  ring.forEach((from, i) => {
    const to = ring[(i + 1) % ring.length], d0 = crossOf(a, b, from) * sign, d1 = crossOf(a, b, to) * sign;
    if (d0 >= 0) kept.push(from);
    if ((d0 > 0 && d1 < 0) || (d0 < 0 && d1 > 0)) {
      const share = d0 / (d0 - d1);
      kept.push([from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]);
    }
  });
  return kept;
}

/** What is left of a convex outline outside another one, in convex pieces. `hole` turns so that its inside is on the left. */
function without(ring: readonly Spot[], hole: readonly Spot[]): Spot[][] {
  const pieces: Spot[][] = [];
  let rest = [...ring];
  hole.forEach((a, i) => {
    const b = hole[(i + 1) % hole.length], outer = cut(rest, a, b, -1);
    if (outer.length > 2) pieces.push(outer);
    rest = cut(rest, a, b, 1);
  });
  return rest.length > 2 ? pieces : [[...ring]];
}

function split(ring: readonly Spot[], random: () => number): Spot[][] {
  // Cuts across the longest side, so that houses stand square to their street.
  const sides = sidesOf(ring), longest = sides.reduce((best, side) => (side.length > best.length ? side : best)), { from, to, length } = longest;
  if (length < LARGEST_HOUSE_M) return [[...ring]];
  const share = 0.4 + random() * 0.2, middle: Spot = [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share], over: Spot = [middle[0] - (to[1] - from[1]), middle[1] + (to[0] - from[0])];
  return ([1, -1] as const).flatMap((sign) => split(cut(ring, middle, over, sign), random));
}

const isInside = (ring: readonly Spot[], spot: Spot, grow: number): boolean => {
  const sign = Math.sign(areaOf(ring));
  return ring.every((a, i) => {
    const b = ring[(i + 1) % ring.length];
    return (crossOf(a, b, spot) * sign) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1) > -grow;
  });
};

const isNear = ({ line }: StreetLine, [minX, maxX, minZ, maxZ]: MarketPlan["reach"]): boolean => {
  for (let i = 0; i < line.length; i += 2) if (line[i] > minX && line[i] < maxX && line[i + 1] > minZ && line[i + 1] < maxZ) return true;
  return false;
};

/** Long streets that only pass by, such as Jaffa Road, keep their width. */
const isMostlyIn = ({ line }: StreetLine, [minX, maxX, minZ, maxZ]: MarketPlan["reach"]): boolean => {
  let inside = 0;
  for (let i = 0; i < line.length; i += 2) if (line[i] > minX && line[i] < maxX && line[i + 1] > minZ && line[i + 1] < maxZ) inside += 1;
  return inside * 4 >= line.length;
};

export function planMarket(city: City, outline: Float32Array, groundAt: (x: number, z: number) => number, random: () => number): MarketPlan {
  const ring = Array.from({ length: outline.length / 2 }, (_, i): Spot => [outline[i * 2], outline[i * 2 + 1]]), xs = ring.map(([x]) => x), zs = ring.map(([, z]) => z);
  const reach = [Math.min(...xs) - 8, Math.max(...xs) + 8, Math.min(...zs) - 8, Math.max(...zs) + 8] as const;
  const alleys = city.lines.filter((line) => line.kind === "walk" && isNear(line, reach)).map(({ name, line }): Line => ({ name, points: Array.from({ length: line.length / 2 }, (_, i): Spot => [line[i * 2], line[i * 2 + 1]]) }));
  // The outline is not quite convex, so it starts as two halves.
  const sign = Math.sign(areaOf(ring)) as 1 | -1, bend = ring.findIndex((spot, i) => crossOf(ring[(i + ring.length - 1) % ring.length], spot, ring[(i + 1) % ring.length]) * sign < 0);
  let pieces: Spot[][] = [[...ring]];
  for (let at = 0; at < ring.length; at++) {
    if (bend < 0) break;
    const [before, here, after] = [ring[(at + ring.length - 1) % ring.length], ring[at], ring[(at + 1) % ring.length]];
    if (crossOf(before, here, after) * sign >= 0) continue;
    pieces = pieces.flatMap((piece) => [cut(piece, here, [here[0] - 10, here[1]], 1), cut(piece, here, [here[0] - 10, here[1]], -1)]).filter((piece) => piece.length > 2);
  }
  const paving = pave(pieces, reach);
  for (const { points } of alleys) {
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i], points[i + 1]], length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / length, uz = (b[1] - a[1]) / length, h = HALF_ALLEY_M;
      const corner = (end: Spot, along: number, side: number): Spot => [end[0] + ux * along * h - uz * side * h, end[1] + uz * along * h + ux * side * h];
      const lane = [corner(a, -1, -1), corner(b, 1, -1), corner(b, 1, 1), corner(a, -1, 1)];
      pieces = pieces.flatMap((piece) => without(piece, lane));
    }
  }
  const rings = pieces.flatMap((piece) => split(piece, random)).filter((piece) => piece.length > 2 && Math.abs(areaOf(piece)) / 2 > SMALLEST_PIECE_M2);
  const isStreet = (spot: Spot): boolean => !rings.some((other) => isInside(other, spot, 0));
  const covered = alleys.find(({ name }) => name === COVERED_STREET) ?? null;
  const houses = rings.map((spots): House => {
    const levels = spots.map(([x, z]) => groundAt(x, z)), streets = sidesOf(spots).filter(({ from, to, outer, length }) => {
      const middle: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], away = Math.hypot(outer[0] - middle[0], outer[1] - middle[1]);
      return length > 1.5 && isStreet([middle[0] + (outer[0] - middle[0]) / away, middle[1] + (outer[1] - middle[1]) / away]);
    });
    const isLarge = Math.abs(areaOf(spots)) / 2 > 45, luck = random();
    return { ring: spots, ground: Math.max(...levels), height: isLarge && luck > 0.45 ? 7.4 + random() * 1.3 : 5.3 + random() * 0.7, roof: isLarge && random() < 0.42 ? "tiles" : "flat", streets };
  });
  const frames = covered ? framesOf(covered.points, Math.min(...zs) + ROOF_END_M, Math.max(...zs) - ROOF_END_M) : [];
  // A post where no house carries the roof, and never in the mouth of an alley.
  const houseAt = createRoofFinder(city.buildings.filter(({ ring: walls }) => walls !== outline));
  const posts = frames.filter((_, n) => n % 2 === 0).flatMap(({ x, z, ux, uz }) => [-1, 1].map((side): Spot => [x - uz * side * POST_OUT_M, z + ux * side * POST_OUT_M]))
    .filter((spot) => houseAt(...spot, 1.7) === null && !houses.some(({ ring: walls }) => isInside(walls, spot, STALL_M + 0.2)) && !alleys.some((alley) => alley !== covered && distanceTo(alley.points, spot) < HALF_ALLEY_M));
  return { houses, alleys, covered, frames, posts, paving, reach };
}

/** Stations of the roof along the covered street, a frame apart. */
function framesOf(points: readonly Spot[], from: number, to: number): Frame[] {
  const frames: Frame[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]], length = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.max(1, Math.round(length / FRAME_M)), ux = (b[0] - a[0]) / length, uz = (b[1] - a[1]) / length;
    for (let n = i === 0 ? 0 : 1; n <= count; n++) {
      const z = a[1] + uz * ((length * n) / count);
      if (z > from && z < to) frames.push({ x: a[0] + ux * ((length * n) / count), z, ux, uz });
    }
  }
  return frames;
}

const distanceTo = (points: readonly Spot[], [x, z]: Spot): number => Math.min(...points.slice(1).map((b, i) => {
  const a = points[i], dx = b[0] - a[0], dz = b[1] - a[1], share = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * share - x, a[1] + dz * share - z);
}));

const PAVING_CELL_M = 4;
function pave(pieces: readonly (readonly Spot[])[], [minX, maxX, minZ, maxZ]: MarketPlan["reach"]): SurfaceBlock {
  const xz: number[] = [], index: number[] = [];
  for (const piece of pieces) {
    for (let x = minX; x < maxX; x += PAVING_CELL_M) {
      const strip = cut(cut(piece, [x, 0], [x, 1], -1), [x + PAVING_CELL_M, 0], [x + PAVING_CELL_M, 1], 1);
      for (let z = minZ; strip.length > 2 && z < maxZ; z += PAVING_CELL_M) {
        const cell = cut(cut(strip, [0, z], [1, z], 1), [0, z + PAVING_CELL_M], [1, z + PAVING_CELL_M], -1);
        if (cell.length < 3) continue;
        const start = xz.length / 2, order = areaOf(cell) > 0 ? [2, 1] : [1, 2];
        xz.push(...cell.flat());
        for (let i = 1; i + 1 < cell.length; i++) index.push(start, start + i - 1 + order[0], start + i - 1 + order[1]);
      }
    }
  }
  return { xz: Float32Array.from(xz), index: Uint16Array.from(index) };
}

const POST_HALF_M = 0.06;
/** Whether a shop, a stall or a post of the roof stands here. */
export const isMarketStone = ({ houses, posts, reach: [minX, maxX, minZ, maxZ] }: MarketPlan, x: number, z: number, margin: number): boolean =>
  x > minX && x < maxX && z > minZ && z < maxZ && (houses.some(({ ring }) => isInside(ring, [x, z], margin + STALL_M)) || posts.some((post) => Math.hypot(post[0] - x, post[1] - z) < margin + POST_HALF_M * 1.5));

/** The lines that people walk on. Those of the market are narrower than on the map, so that nobody walks into a stall. */
export const walkLines = (lines: readonly StreetLine[], { reach }: MarketPlan): StreetLine[] =>
  lines.map((line) => (line.kind === "walk" && line.width > WALK_WIDTH_M && line.name !== OPEN_STREET && isMostlyIn(line, reach) ? { ...line, width: WALK_WIDTH_M } : line));

const STONES: readonly Rgb[] = [[0.9, 0.77, 0.58], [0.86, 0.74, 0.57], [0.93, 0.83, 0.66], [0.84, 0.7, 0.52]];
const TRIM: Rgb = [0.78, 0.7, 0.56], TILE: Rgb = [0.93, 0.9, 0.86], RUST: Rgb = [0.22, 0.09, 0.06], STEEL: Rgb = [0.42, 0.43, 0.43], WHITE: Rgb = [0.82, 0.8, 0.74], SHEET: Rgb = [0.93, 0.93, 0.88];
const ROOFS: readonly Rgb[] = [[0.7, 0.68, 0.62], [0.6, 0.57, 0.5], [0.78, 0.77, 0.74], [0.5, 0.48, 0.44], [0.66, 0.6, 0.5]];
const AWNINGS: readonly Rgb[] = [[0.5, 0.05, 0.05], [0.04, 0.12, 0.34], [0.72, 0.62, 0.42], [0.05, 0.25, 0.14], [0.62, 0.61, 0.57], [0.6, 0.24, 0.05], [0.42, 0.03, 0.09]];
const SIGNS: readonly Rgb[] = [[0.55, 0.05, 0.04], [0.05, 0.16, 0.4], [0.7, 0.48, 0.05], [0.06, 0.26, 0.13], [0.09, 0.08, 0.08], [0.72, 0.7, 0.64]];
/** Oranges, tomatoes, lemons, greens, aubergines, nuts, olives and spices. */
const GOODS: readonly Rgb[] = [[0.571, 0.238, 0.071], [0.434, 0.069, 0.057], [0.605, 0.477, 0.118], [0.103, 0.238, 0.059], [0.1, 0.042, 0.106], [0.264, 0.155, 0.085], [0.183, 0.196, 0.061], [0.476, 0.245, 0.079], [0.237, 0.339, 0.096], [0.394, 0.093, 0.145]];
const SHUTTERS: readonly Rgb[] = [[0.3, 0.33, 0.34], [0.1, 0.24, 0.3], [0.34, 0.12, 0.09], [0.36, 0.3, 0.16]];

/** `goods` takes the small things in the shops, which throw no shadow that one can see. */
export function buildMarket(mason: Mason, goods: Mason, plan: MarketPlan, groundAt: (x: number, z: number) => number, isFine: boolean, random: () => number): void {
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  for (const house of plan.houses) {
    const { ring, ground, height, streets, roof } = house, top = ground + height, stone = pick(STONES), low = Math.min(...ring.map(([x, z]) => groundAt(x, z))) - 0.6;
    for (const side of sidesOf(ring)) {
      const isStreet = streets.some(({ index }) => index === side.index);
      if (isStreet) shopFront(mason, goods, side, low, top, stone, groundAt, isFine, random);
      else mason.wall("rough", stone, side.from, side.to, side.outer, low, top);
    }
    if (roof === "tiles") tiles(mason, ring, top);
    else {
      mason.floor("trim", pick(ROOFS), ring, top - 0.4);
      mason.moulding("trim", TRIM, ring, true, areaOf(ring) < 0, [[0, top - 0.12], [0.07, top - 0.1], [0.07, top], [-0.2, top], [-0.2, top - 0.4]]);
      // Water tanks and air conditioners.
      const [x, z] = [0, 1].map((i) => ring.reduce((sum, spot) => sum + spot[i], 0) / ring.length);
      if (Math.abs(areaOf(ring)) > 60) {
        mason.box("trim", WHITE, x - 0.7, x + 0.7, z - 0.5, z + 0.5, top - 0.4, top + 0.6);
        if (random() < 0.6) mason.turned("metal", random() < 0.5 ? WHITE : [0.03, 0.03, 0.03], [x + 1.9, z + 0.4], [[0.55, top - 0.4], [0.55, top + 0.75], [0, top + 0.95]], isFine ? 12 : 8);
      }
    }
  }
  coverStreet(mason, plan, groundAt, isFine);
  for (const { name, points } of plan.alleys) {
    if (name === COVERED_STREET || name === OPEN_STREET) continue;
    for (let i = 0; i + 1 < points.length; i++) coverAlley(mason, plan, points[i], points[i + 1], groundAt, isFine);
  }
}

function tiles(mason: Mason, ring: readonly Spot[], top: number): void {
  const middle = [0, 1].map((i) => ring.reduce((sum, spot) => sum + spot[i], 0) / ring.length), over = ring.map(([x, z]): Spot => [x + (x - middle[0]) * 0.05, z + (z - middle[1]) * 0.05]);
  const sides = sidesOf(over), long = sides.reduce((best, side) => (side.length > best.length ? side : best)), rise = Math.min(...sides.map(({ length }) => length), 9) * 0.27 + 0.4;
  const direction = [(long.to[0] - long.from[0]) / long.length, (long.to[1] - long.from[1]) / long.length], half = Math.max(0, long.length / 2 - 4) * 0.8;
  const ridge = [-1, 1].map((sign): [number, number, number] => [middle[0] + direction[0] * half * sign, top + rise, middle[1] + direction[1] * half * sign]);
  const nearest = ([x, z]: Spot): number => ((x - middle[0]) * direction[0] + (z - middle[1]) * direction[1] < 0 ? 0 : 1);
  for (const { from, to, outer } of sides) {
    const [i, j] = [nearest(from), nearest(to)], lit: [number, number, number] = [outer[0] - (from[0] + to[0]) / 2, 0, outer[1] - (from[1] + to[1]) / 2], size = Math.hypot(lit[0], lit[2]) || 1;
    const facing: [number, number, number] = [(lit[0] / size) * 0.5, 0.86, (lit[2] / size) * 0.5], a: [number, number, number] = [from[0], top - 0.05, from[1]], b: [number, number, number] = [to[0], top - 0.05, to[1]];
    mason.face("tiles", TILE, i === j ? [a, b, ridge[i]] : [a, b, ridge[j], ridge[i]], facing);
  }
  mason.floor("trim", TRIM, over, top - 0.05, false);
}

/** A wall on a street: open shops with their stalls and awnings, and windows above them. */
function shopFront(mason: Mason, small: Mason, side: Side, low: number, top: number, stone: Rgb, groundAt: (x: number, z: number) => number, isFine: boolean, random: () => number): void {
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  const { from, to, outer, length } = side, ux = (to[0] - from[0]) / length, uz = (to[1] - from[1]) / length, middle: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], size = Math.hypot(outer[0] - middle[0], outer[1] - middle[1]), nx = (outer[0] - middle[0]) / size, nz = (outer[1] - middle[1]) / size;
  const at = (along: number, up: number, away: number): [number, number, number] => [from[0] + ux * along + nx * away, up, from[1] + uz * along + nz * away];
  const slab = (skin: "metal" | "trim", tint: Rgb, a0: number, a1: number, away0: number, away1: number, bottom: number, high: number): void => {
    mason.face(skin, tint, [at(a0, bottom, away1), at(a1, bottom, away1), at(a1, high, away1), at(a0, high, away1)], [nx, 0, nz]);
    mason.face(skin, tint, [at(a0, high, away0), at(a1, high, away0), at(a1, high, away1), at(a0, high, away1)], [0, 1, 0]);
    for (const [end, sign] of [[a0, -1], [a1, 1]]) mason.face(skin, tint, [at(end, bottom, away0), at(end, bottom, away1), at(end, high, away1), at(end, high, away0)], [ux * sign, 0, uz * sign]);
  };
  const count = Math.max(length > 2.4 ? 1 : 0, Math.floor((length - 0.6) / SHOP_M)), step = count ? (length - 0.6) / count : 0, openings: Opening[] = [];
  for (let i = 0; i < count; i++) {
    const place = 0.3 + step * (i + 0.5), wide = Math.min(step - 0.5, 3.4), floor = groundAt(at(place, 0, 0.6)[0], at(place, 0, 0.6)[2]) + PAVEMENT_LIFT_M, isShut = random() < 0.13, a0 = place - wide / 2, a1 = place + wide / 2;
    openings.push({ at: place, sill: floor, wide, tall: HEADROOM_M, deep: isShut ? 0.12 : 1.1, fill: isShut ? "none" : "room", hasSill: false });
    if (isShut) {
      const tint = pick(SHUTTERS);
      mason.face("metal", tint, [at(a0, floor, -0.12), at(a1, floor, -0.12), at(a1, floor + HEADROOM_M, -0.12), at(a0, floor + HEADROOM_M, -0.12)], [nx, 0, nz]);
      if (isFine) for (let bar = 1; bar < 9; bar++) small.face("metal", [tint[0] * 0.6, tint[1] * 0.6, tint[2] * 0.6], [at(a0, floor + bar * 0.3, -0.11), at(a1, floor + bar * 0.3, -0.11), at(a1, floor + bar * 0.3 + 0.04, -0.11), at(a0, floor + bar * 0.3 + 0.04, -0.11)], [nx, 0, nz]);
    } else {
      // Shelves at the back of the shop.
      if (isFine) for (const shelf of [0.95, 1.4, 1.85]) for (let across = a0 + 0.1; across < a1 - 0.3;) {
        const broad = 0.22 + random() * 0.4, end = Math.min(across + broad, a1 - 0.1);
        small.face("metal", pick(GOODS), [at(across, floor + shelf, -1.05), at(end, floor + shelf, -1.05), at(end, floor + shelf + 0.2 + random() * 0.12, -1.05), at(across, floor + shelf + 0.2 + random() * 0.12, -1.05)], [nx, 0, nz]);
        across = end + 0.03;
      }
      // A counter with boxes that slope towards the buyers.
      const deep = STALL_M - 0.1, tint = pick([[0.08, 0.17, 0.12], [0.36, 0.36, 0.34], [0.2, 0.12, 0.06], [0.62, 0.6, 0.55]] as const);
      slab("metal", tint, a0, a1, 0, deep, floor - 0.3, floor + 0.62);
      const boxes = isFine ? 4 : 2, rows = isFine ? 2 : 1;
      for (let row = 0; row < rows; row++) for (let box = 0; box < boxes; box++) {
        const goods = pick(GOODS), b0 = a0 + (wide * box) / boxes + 0.04, b1 = a0 + (wide * (box + 1)) / boxes - 0.04, [near, far] = [deep - (deep * row) / rows - 0.03, deep - (deep * (row + 1)) / rows + 0.03], base = floor + 0.66 + (row * 0.42) / rows, heap = 0.42 / rows + 0.06;
        // A heap: higher at the back and in its middle.
        const m: [number, number, number] = at((b0 + b1) / 2, base + heap * 0.86, (near + far) / 2), ends = [at(b0, base, near), at(b1, base, near), at(b1, base + heap * 0.8, far), at(b0, base + heap * 0.8, far)];
        ends.forEach((end, k) => small.face("metal", goods, [end, ends[(k + 1) % 4], m], [nx * 0.4 + (k === 1 ? ux : k === 3 ? -ux : 0) * 0.4, 1, nz * 0.4 + (k === 1 ? uz : k === 3 ? -uz : 0) * 0.4]));
        small.face("metal", WHITE, [at(b0, floor + 0.62, near + 0.02), at(b1, floor + 0.62, near + 0.02), at(b1, base + 0.05, near + 0.02), at(b0, base + 0.05, near + 0.02)], [nx, 0, nz]);
      }
    }
    const sign = pick(SIGNS), over = floor + HEADROOM_M + 0.12;
    slab("metal", sign, a0 + 0.1, a1 - 0.1, 0, 0.1, over, over + 0.5);
    if (isFine) small.face("metal", sign[0] > 0.6 ? [0.1, 0.1, 0.1] : WHITE, [at(a0 + wide * 0.2, over + 0.17, 0.11), at(a1 - wide * 0.2, over + 0.17, 0.11), at(a1 - wide * 0.2, over + 0.33, 0.11), at(a0 + wide * 0.2, over + 0.33, 0.11)], [nx, 0, nz]);
    if (random() < 0.82) {
      const colour = pick(AWNINGS), strips = isFine && random() < 0.6 ? Math.round((wide + 0.3) / 0.4) : 1, w0 = a0 - 0.15, share = (wide + 0.3) / strips, reach = 1.35, high = over + 0.04, edge = high - 0.5;
      for (let strip = 0; strip < strips; strip++) {
        const tint = strip % 2 ? WHITE : colour, b0 = w0 + share * strip, b1 = b0 + share;
        for (const sign of [1, -1]) mason.face("metal", tint, [at(b0, high, 0.1), at(b1, high, 0.1), at(b1, edge, reach), at(b0, edge, reach)], [nx * 0.3 * sign, sign, nz * 0.3 * sign]);
        for (const sign of [1, -1]) mason.face("metal", tint, [at(b0, edge, reach), at(b1, edge, reach), at(b1, edge - 0.2, reach), at(b0, edge - 0.2, reach)], [nx * sign, 0, nz * sign]);
      }
    }
  }
  const upper = groundAt(middle[0], middle[1]) + 4.9;
  if (top - upper > 2) for (let i = 0; i < Math.floor(length / 2.8); i++) {
    openings.push({ at: (length * (i + 0.5)) / Math.floor(length / 2.8), sill: upper, wide: 0.95, tall: 1.55, head: random() < 0.3 ? "round" : "flat", bars: isFine ? [0.14, 0.27, 0.25] : null });
  }
  mason.wall("rough", stone, from, to, outer, low, top, openings, TRIM);
}

/** The long roof over the covered street: sheets that let light through, on trusses of reddish steel. */
function coverStreet(mason: Mason, { frames, posts }: MarketPlan, groundAt: (x: number, z: number) => number, isFine: boolean): void {
  const at = ({ x, z, ux, uz }: Frame): ((side: number, up: number) => [number, number, number]) => {
    const ground = groundAt(x, z);
    return (side, up) => [x - uz * side, ground + up, z + ux * side];
  };
  frames.forEach((frame, n) => {
    const here = at(frame), next = n + 1 < frames.length ? at(frames[n + 1]) : null, { ux, uz } = frame;
    for (const side of [-1, 1]) {
      const edge = HALF_ROOF_M * side, tint: Rgb = (n * 7 + (side > 0 ? 3 : 0)) % 11 === 0 ? [0.95, 0.75, 0.2] : (n * 5 + side) % 7 === 0 ? [0.72, 0.8, 0.72] : SHEET;
      beam(mason, here(edge, EAVES_M - 0.05), here(0, RIDGE_M - 0.05), 0.05);
      if (isFine) beam(mason, here(0, EAVES_M), here(edge / 2, (EAVES_M + RIDGE_M) / 2), 0.025);
      if (!next) continue;
      mason.face("sheet", tint, [here(edge, EAVES_M), next(edge, EAVES_M), next(0, RIDGE_M), here(0, RIDGE_M)], [-uz * side * 0.6, 0.8, ux * side * 0.6]);
      beam(mason, here(edge, EAVES_M - 0.06), next(edge, EAVES_M - 0.06), 0.06);
      if (isFine) beam(mason, here(edge / 2, (EAVES_M + RIDGE_M) / 2 - 0.05), next(edge / 2, (EAVES_M + RIDGE_M) / 2 - 0.05), 0.03);
    }
    if (next) beam(mason, here(0, RIDGE_M - 0.06), next(0, RIDGE_M - 0.06), 0.05);
    beam(mason, here(-HALF_ROOF_M, EAVES_M), here(HALF_ROOF_M, EAVES_M), 0.035);
    if (n % 2 === 1) lamp(mason, here(0, EAVES_M - 0.1), isFine);
  });
  for (const [x, z] of posts) mason.box("metal", RUST, x - POST_HALF_M, x + POST_HALF_M, z - POST_HALF_M, z + POST_HALF_M, groundAt(x, z) - 0.3, groundAt(x, z) + EAVES_M);
}

function coverAlley(mason: Mason, plan: MarketPlan, a: Spot, b: Spot, groundAt: (x: number, z: number) => number, isFine: boolean): void {
  // Only where there are shops on both sides.
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / length, uz = (b[1] - a[1]) / length, isBetween = (at: number): boolean =>
    [-1, 1].every((side) => plan.houses.some(({ ring }) => isInside(ring, [a[0] + ux * at - uz * side * (HALF_ALLEY_M + 0.6), a[1] + uz * at + ux * side * (HALF_ALLEY_M + 0.6)], 0)));
  const step = 1, open = Array.from({ length: Math.floor(length / step) + 1 }, (_, i) => i * step).filter(isBetween);
  if (open.length < 6) return;
  const [start, end] = [open[0], open[open.length - 1]], count = Math.max(1, Math.round((end - start) / 5));
  for (let n = 0; n < count; n++) {
    const [s, e] = [n, n + 1].map((i): Spot => { const at = start + ((end - start) * i) / count; return [a[0] + ux * at, a[1] + uz * at]; });
    const level = groundAt((s[0] + e[0]) / 2, (s[1] + e[1]) / 2) + 4.75;
    mason.vault("sheet", SHEET, s, e, HALF_ALLEY_M + 0.1, level, 1);
    const bow = isFine ? 6 : 4, at = (i: number): [number, number, number] => { const angle = Math.PI * (i / bow); return [s[0] + uz * Math.cos(angle) * HALF_ALLEY_M, level + Math.sin(angle) * 0.96, s[1] - ux * Math.cos(angle) * HALF_ALLEY_M]; };
    for (let i = 0; i < bow; i++) beam(mason, at(i), at(i + 1), 0.045);
    beam(mason, at(0), at(bow), 0.03);
    if (n % 2 === 1) lamp(mason, [s[0], level - 0.05, s[1]], isFine);
  }
}

/** A square bar between two points. Only the faces that one can tell apart. */
function beam(mason: Mason, a: readonly [number, number, number], b: readonly [number, number, number], half: number): void {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], flat = Math.hypot(d[0], d[2]) || 1, side = [(-d[2] / flat) * half, 0, (d[0] / flat) * half], length = Math.hypot(...d), up = [(-d[0] * d[1]) / (flat * length) * half, (flat / length) * half, (-d[2] * d[1]) / (flat * length) * half];
  const corner = (end: readonly number[], s: number, u: number): [number, number, number] => [end[0] + side[0] * s + up[0] * u, end[1] + up[1] * u, end[2] + side[2] * s + up[2] * u];
  const turns = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  turns.forEach(([s, u], i) => {
    const [t, v] = turns[(i + 1) % 4], ns = (s + t) / 2, nu = (u + v) / 2;
    mason.face("metal", RUST, [corner(a, s, u), corner(b, s, u), corner(b, t, v), corner(a, t, v)], [side[0] * ns + up[0] * nu, up[1] * nu, side[2] * ns + up[2] * nu]);
  });
}

function lamp(mason: Mason, [x, top, z]: readonly [number, number, number], isFine: boolean): void {
  mason.turned("metal", STEEL, [x, z], [[0.32, top - 0.85], [0.1, top - 0.6], [0.02, top - 0.55], [0.02, top]], isFine ? 10 : 6);
  mason.turned("lit", WHITE, [x, z], [[0, top - 0.98], [0.16, top - 0.92], [0.22, top - 0.84]], isFine ? 8 : 5);
}
