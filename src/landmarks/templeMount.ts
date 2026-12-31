import type { Building, Plate, Terrain } from "../data/cityData";
import { isInside } from "../data/geometry";
import { groundAt } from "../scene/terrain";
import { crescent } from "./domeOfTheRock";
import { leadDome } from "./aqsa";
import { areaOf, DARK_ROOM, type Mason, type Opening, type Rgb, type Spot } from "./mason";
import { between, inward, isNearEdge, lengthOf, move } from "./oldCityGround";
import { bandAround, manySided, sidesOf, wallsAround } from "./shapes";

/**
 * The Temple Mount, al-Haram al-Sharif: the walls that hold it up, the platform with its stairs and arcades, small domes and minarets.
 * In city coordinates: "along" is x, "out" is z and heights are levels. The lines are mapped, the heights are estimates. See docs/landmarks.md.
 */
const STONE: Rgb = [0.93, 0.84, 0.68], PALE: Rgb = [0.9, 0.86, 0.77], TRIM: Rgb = [0.82, 0.74, 0.6], STEP: Rgb = [0.86, 0.82, 0.73], LEAD: Rgb = [0.4, 0.42, 0.43];
/** Corners of the outline between which other parts of the drawing stand: the wall with battlements, and the Western Wall. */
const NORTH_EAST: Spot = [1899.7, 299.4], SOUTH_WEST: Spot = [1780.6, 793.2], PRAYER_FROM: Spot = [1644.8, 671], PRAYER_TO: Spot = [1655.1, 729.3];
const WALL_THICK_M = 1.5, ENCLOSURE_M = 3.2;

interface MinaretPlan { spot: Spot; isRound: boolean; tall: number; wide: number }
/** The four minarets. The heights of the first two have a source; their places are estimates beside the mapped gates and corners. */
const MINARETS: readonly MinaretPlan[] = [
  { spot: [1592, 340], isRound: false, tall: 38.5, wide: 5 }, { spot: [1634.5, 603], isRound: false, tall: 35, wide: 4.6 },
  { spot: [1676.5, 804], isRound: false, tall: 23, wide: 3.8 }, { spot: [1846, 311.5], isRound: true, tall: 29, wide: 4 },
];

const spotsOf = (ring: Float32Array): Spot[] => Array.from({ length: ring.length / 2 }, (_, i): Spot => [ring[i * 2], ring[i * 2 + 1]]);
const plateOf = (terrain: Terrain, name: Plate["name"]): Plate | undefined => terrain.plates.find((plate) => plate.name === name);
const nearest = (ring: readonly Spot[], to: Spot): number => ring.reduce((best, spot, i) => (lengthOf(spot, to) < lengthOf(ring[best], to) ? i : best), 0);

export interface MountPlan {
  mount: Plate; platform: Plate; stairs: readonly Plate[];
  /** The wall from the north east corner over the west to the south, without the place of prayer. The esplanade is on its inner side. */
  walls: readonly (readonly Spot[])[];
  /** The Western Wall where it is open to the plaza, from north to south. */
  prayer: readonly Spot[]; plaza: Plate;
}

export function planMount(terrain: Terrain): MountPlan | null {
  const mount = plateOf(terrain, "mount"), platform = plateOf(terrain, "platform"), plaza = plateOf(terrain, "plaza");
  if (!mount || !platform || !plaza) return null;
  const ring = spotsOf(mount.ring), line = ring.slice(nearest(ring, NORTH_EAST), nearest(ring, SOUTH_WEST) + 1), from = nearest(line, PRAYER_FROM), to = nearest(line, PRAYER_TO);
  return { mount, platform, plaza, stairs: terrain.plates.filter(({ name }) => name === "stairs"), walls: [line.slice(0, from + 1), line.slice(to)], prayer: line.slice(from, to + 1) };
}

/** Tells where the walls and the edge of the platform stop someone on foot. The stairs stay open between their parapets. */
export function createMountFinder({ walls, prayer, platform, stairs }: MountPlan): (x: number, z: number, margin: number) => boolean {
  const ring = spotsOf(platform.ring), steps = stairs.map((plate) => spotsOf(plate.ring));
  const sides = stairs.map((plate) => { const [a, b, c, d] = spotsOf(plate.ring); return [[a, d], [b, c]] as const; }).flat();
  return (x, z, margin) => {
    if (MINARETS.some(({ spot, wide }) => Math.max(Math.abs(x - spot[0]), Math.abs(z - spot[1])) < wide * 0.6 + margin)) return true;
    // The parapets beside the steps, or one could step off into the air.
    if (sides.some(([from, to]) => isNearEdge(from, to, x, z, 0.4 + margin))) return true;
    if ([...walls, prayer].some((line) => line.slice(1).some((b, i) => isNearEdge(line[i], b, x, z, 0.8 + margin)))) return true;
    if (!ring.some((a, i) => isNearEdge(a, ring[(i + 1) % ring.length], x, z, 0.35 + margin))) return false;
    return !steps.some(([a, b, c, d]) => {
      // The slope begins under the arcade, two metres before its first step.
      const down: Spot = [(d[0] - a[0]) / 7, (d[1] - a[1]) / 7], length = lengthOf(a, b), across = ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / length, deep = (x - a[0]) * down[0] + (z - a[1]) * down[1];
      return across > margin && across < length - margin && deep > -4 && deep < 3 && c.length > 0;
    });
  };
}

/** What the map holds inside the walls and south of them, beside the great buildings. */
export interface MountHouses { shrines: readonly Building[]; /** Old schools, gates and porches along the walls. */ houses: readonly Building[]; /** Foundations in the archaeological garden, which the map lists as buildings. */ ruins: readonly Building[] }

export function buildMount(mason: Mason, terrain: Terrain, plan: MountPlan, { shrines, houses, ruins }: MountHouses, isFine: boolean): void {
  const { mount, platform, stairs, walls } = plan;
  for (const line of walls) for (let i = 0; i + 1 < line.length; i++) retaining(mason, terrain, line[i], line[i + 1], mount.level);
  const ring = spotsOf(platform.ring);
  wallsAround(mason, "ashlar", PALE, ring, mount.level - 0.4, platform.level);
  bandAround(mason, "trim", PALE, ring, [[0, platform.level - 0.28], [0.12, platform.level - 0.22], [0.12, platform.level + 0.02], [-0.5, platform.level + 0.02]]);
  // Large slabs of pale stone. The picture of the stones serves as paving when it lies flat.
  mason.floor("ashlar", [0.98, 0.95, 0.89], ring, platform.level + 0.03);
  for (const plate of stairs) flight(mason, spotsOf(plate.ring), platform.level, mount.level, isFine);
  for (const { ring: outline, base, height } of shrines) shrine(mason, spotsOf(outline), base, Math.max(4, height), isFine);
  for (const { ring: outline, base, areaM2, name } of houses) house(mason, spotsOf(outline), base, areaM2 > 150 || name ? 7.4 : 4.6, isFine);
  for (const { ring: outline } of ruins) buildRuin(mason, terrain, outline);
  for (const minaret of MINARETS) buildMinaret(mason, minaret, mount.level, isFine);
}

function retaining(mason: Mason, terrain: Terrain, a: Spot, b: Spot, level: number): void {
  const into = inward(a, b), pieces = Math.max(1, Math.round(lengthOf(a, b) / 24));
  for (let k = 0; k < pieces; k++) {
    const p = between(a, b, k / pieces), q = between(a, b, (k + 1) / pieces), ip = move(p, into, WALL_THICK_M), iq = move(q, into, WALL_THICK_M), top = level + ENCLOSURE_M;
    const foot = Math.min(...[p, q].map((spot) => groundAt(terrain, ...move(spot, into, -1)))) - 1.5;
    mason.wall("rampart", STONE, p, q, move(p, into, -9), foot, top);
    mason.wall("rampart", STONE, ip, iq, move(ip, into, 9), level - 0.3, top);
    mason.face("trim", TRIM, [[p[0], top, p[1]], [q[0], top, q[1]], [iq[0], top, iq[1]], [ip[0], top, ip[1]]], [0, 1, 0]);
  }
}

/** How far the outline of the stairs goes in under the platform, as in tools/plates.py. */
const UNDER_M = 0.6;
/** One flight of stairs with its arcade. The ring runs along the head of the stairs and back along their foot. */
function flight(mason: Mason, [under, underEnd, c, d]: readonly Spot[], high: number, low: number, isFine: boolean): void {
  const depth = lengthOf(under, d), a = between(under, d, UNDER_M / depth), b = between(underEnd, c, UNDER_M / depth);
  const length = lengthOf(a, b), count = isFine ? 20 : 10, run = lengthOf(a, d), down: Spot = [(d[0] - a[0]) / run, (d[1] - a[1]) / run], along: Spot = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], rise = (high - low) / count;
  for (let i = 0; i < count; i++) {
    const p = move(a, down, (i * run) / count), q = move(b, down, (i * run) / count), p2 = move(a, down, ((i + 1) * run) / count), q2 = move(b, down, ((i + 1) * run) / count), top = high - i * rise;
    mason.face("trim", STEP, [[p[0], top, p[1]], [q[0], top, q[1]], [q2[0], top, q2[1]], [p2[0], top, p2[1]]], [0, 1, 0]);
    mason.wall("trim", PALE, p2, q2, move(p2, down, 5), top - rise, top);
  }
  for (const [head, foot, sign] of [[a, d, -1], [b, c, 1]] as const) {
    const side: Spot = [along[0] * sign, along[1] * sign], outer = move(head, side, 0.5);
    for (const [spot, end, facing] of [[outer, move(foot, side, 0.5), side], [head, foot, [-side[0], -side[1]]]] as const) mason.face("ashlar", PALE, [[spot[0], low - 0.4, spot[1]], [end[0], low - 0.4, end[1]], [end[0], low + 0.4, end[1]], [spot[0], high + 0.4, spot[1]]], [facing[0], 0, facing[1]]);
    const end = move(foot, side, 0.5);
    mason.face("trim", TRIM, [[head[0], high + 0.4, head[1]], [outer[0], high + 0.4, outer[1]], [end[0], low + 0.4, end[1]], [foot[0], low + 0.4, foot[1]]], [down[0] * 0.5, 1, down[1] * 0.5]);
    mason.wall("trim", PALE, foot, end, move(foot, down, 5), low - 0.4, low + 0.4);
  }
  // The arcade stands at the head of the stairs, on slender columns between two piers.
  const arches = Math.max(3, Math.round(length / 3.6)), thick = 1.05, pier = 0.75, wide = (length - pier * 2) / arches, spring = high + 3.5, top = high + 6.1, front = move(a, down, -0.3), frontEnd = move(b, down, -0.3), back = move(front, down, -thick), backEnd = move(frontEnd, down, -thick);
  const openings = (deep: number, surround: number): Opening[] => Array.from({ length: arches }, (_, i): Opening => ({ at: pier + wide * (i + 0.5), sill: spring, wide: wide - 0.5, tall: Math.min(1.75, wide * 0.6), head: "pointed", deep, fill: "none", surround }));
  mason.wall("ashlar", PALE, front, frontEnd, move(front, down, 9), spring, top, openings(thick, isFine ? 0.22 : 0), TRIM);
  mason.wall("ashlar", PALE, back, backEnd, move(back, down, -9), spring, top, openings(0.02, isFine ? 0.22 : 0), TRIM);
  for (const [p, q, sign] of [[front, back, -1], [frontEnd, backEnd, 1]] as const) mason.wall("ashlar", PALE, p, q, move(p, along, sign * 9), high, top);
  const rim = [front, frontEnd, backEnd, back];
  // The underside of the wall between the arches.
  for (let i = 0; i <= arches; i++) {
    const from = pier + wide * i - (i > 0 ? 0.25 : 0), to = pier + wide * i + (i < arches ? 0.25 : 0);
    mason.floor("ashlar", PALE, [move(front, along, from), move(front, along, to), move(back, along, to), move(back, along, from)], spring, false);
  }
  mason.floor("trim", TRIM, rim, top);
  bandAround(mason, "trim", TRIM, rim, [[0, top - 0.4], [0.22, top - 0.2], [0.22, top + 0.05], [0, top + 0.08]]);
  for (const at of [0, length - pier]) mason.prism("ashlar", PALE, [move(front, along, at), move(front, along, at + pier), move(back, along, at + pier), move(back, along, at)], high - 0.2, spring);
  for (let i = 1; i < arches; i++) mason.turned("trim", STONE, move(between(front, back, 0.5), along, pier + wide * i), [[0.36, high], [0.36, high + 0.3], [0.21, high + 0.5], [0.2, spring - 0.5], [0.4, spring - 0.12], [0.4, spring]], isFine ? 10 : 6);
}

/** A plain old building of stone with pointed arches, a flat roof and a few low domes. */
function house(mason: Mason, outline: readonly Spot[], base: number, tall: number, isFine: boolean): void {
  const ring = areaOf(outline) > 0 ? outline : [...outline].reverse(), top = base + tall, box = [Math.min(...ring.map(([x]) => x)), Math.max(...ring.map(([x]) => x)), Math.min(...ring.map(([, z]) => z)), Math.max(...ring.map(([, z]) => z))];
  wallsAround(mason, "rough", STONE, ring, base - 6, top, ({ length }) => {
    const count = Math.floor(length / 4.6);
    return Array.from({ length: count }, (_, i): Opening => ({ at: (length / count) * (i + 0.5), sill: base + 0.1, wide: 2.5, tall: tall * 0.62, head: "pointed", deep: 0.45, fill: i % 3 === 1 ? "dark" : "stone", hasSill: false, surround: isFine ? 0.22 : 0 }));
  }, TRIM);
  mason.floor("trim", TRIM, ring, top - 0.4);
  bandAround(mason, "trim", TRIM, ring, [[0, top - 0.35], [0.14, top - 0.25], [0.14, top], [-0.35, top], [-0.35, top - 0.4]]);
  const isIn = new Float32Array(ring.flat());
  if (tall < 6) return;
  for (let x = box[0] + 3.6; x < box[1] - 2; x += 6.4) for (let z = box[2] + 3.6; z < box[3] - 2; z += 6.4) {
    if ([[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].every(([a, b]) => isInside(isIn, x + a, z + b))) mason.turned("trim", PALE, [x, z], [[2.2, top - 0.42], [2, top + 0.15], [1.35, top + 0.6], [0, top + 0.85]], isFine ? 16 : 8);
  }
}

/** The lowest courses of walls, as they were dug out. */
export function buildRuin(mason: Mason, terrain: Terrain, line: Float32Array): void {
  const outline = spotsOf(line), ring = areaOf(outline) > 0 ? outline : [...outline].reverse(), around = ring.reduce((sum, a, i) => sum + lengthOf(a, ring[(i + 1) % ring.length]), 0);
  // A long thin outline is the wall itself, seen from above.
  if (Math.abs(areaOf(ring)) / (around / 2) < 2.4) {
    const levels = ring.map((spot) => groundAt(terrain, ...spot));
    mason.prism("rampart", STONE, ring, Math.min(...levels) - 1, levels.reduce((sum, level) => sum + level, 0) / levels.length + 1.5, { skin: "trim", tint: TRIM });
    return;
  }
  const thick = 1.1;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], length = lengthOf(a, b), out = inward(a, b), pieces = Math.max(1, Math.round(length / 5));
    if (length < 1.2) return;
    for (let k = 0; k < pieces; k++) {
      const p = between(a, b, k / pieces), q = between(a, b, (k + 1) / pieces), ground = Math.min(groundAt(terrain, ...p), groundAt(terrain, ...q)), up = ground + 0.9 + ((i * 7 + k * 5) % 6) * 0.22;
      const block = [p, q, move(q, out, -thick), move(p, out, -thick)];
      mason.prism("rampart", STONE, block, ground - 1, up, { skin: "trim", tint: TRIM });
    }
  });
}

/** A small domed building of four or more sides. */
function shrine(mason: Mason, outline: readonly Spot[], base: number, height: number, isFine: boolean): void {
  const ring = areaOf(outline) > 0 ? outline : [...outline].reverse(), middle: Spot = [ring.reduce((sum, [x]) => sum + x, 0) / ring.length, ring.reduce((sum, [, z]) => sum + z, 0) / ring.length], reach = Math.min(...ring.map((spot, i) => lengthOf(between(spot, ring[(i + 1) % ring.length], 0.5), middle)));
  const walls = height * 0.68, drum = manySided(middle, reach * 1.72);
  wallsAround(mason, "ashlar", PALE, ring, base - 0.4, base + walls, ({ length, index }) => (length < 1.6 ? [] : [{ at: length / 2, sill: base + (index === 0 ? 0.1 : 0.9), wide: Math.min(1.5, length * 0.5), tall: walls * (index === 0 ? 0.68 : 0.45), head: "pointed", deep: 0.25, fill: index === 0 ? "wood" : "stone", surround: 0.12 }]), TRIM);
  mason.floor("trim", TRIM, ring, base + walls);
  bandAround(mason, "trim", TRIM, ring, [[0, base + walls - 0.2], [0.16, base + walls - 0.08], [0.16, base + walls + 0.1], [0, base + walls + 0.12]]);
  wallsAround(mason, "ashlar", PALE, drum, base + walls, base + walls + reach * 0.3);
  leadDome(mason, middle, base + walls + reach * 0.3, reach * 0.88, reach * 0.92, false, LEAD);
  mason.turned("metal", DARK_ROOM, middle, [[0.05, base + walls + reach * 1.2], [0.05, base + walls + reach * 1.2 + 0.9]], 4);
  void isFine;
}

function buildMinaret(mason: Mason, { spot, isRound, tall, wide }: MinaretPlan, base: number, isFine: boolean): void {
  const sides = isRound ? (isFine ? 20 : 12) : 4, turn = isRound ? 0 : Math.PI / 4, reach = isRound ? wide / 2 : wide / 2 / Math.cos(Math.PI / 4), gallery = base + tall * 0.74, body = (from: number, to: number, share: number): void => mason.turned("ashlar", STONE, spot, [[reach * share, from], [reach * share, to]], sides, isRound, turn);
  const foot = manySided(spot, wide * 1.2, 4);
  mason.prism("ashlar", STONE, foot, base - 6, base + tall * 0.22, { skin: "trim", tint: TRIM });
  body(base + tall * 0.2, gallery, 1);
  for (const share of [0.22, 0.4, 0.57]) mason.turned("trim", TRIM, spot, [[reach, base + tall * share - 0.25], [reach * 1.09, base + tall * share - 0.1], [reach * 1.09, base + tall * share + 0.12], [reach, base + tall * share + 0.25]], sides, false, turn);
  // Blind windows between the bands, and the gallery on its widening courses.
  if (!isRound) for (const { from, to, outer, length } of sidesOf(manySided(spot, wide + 0.04, 4))) mason.wall("ashlar", STONE, from, to, outer, base + tall * 0.43, base + tall * 0.55, [{ at: length / 2, sill: base + tall * 0.45, wide: 1, tall: tall * 0.07, head: "round", deep: 0.35, fill: "dark", hasSill: false, surround: 0.2 }], TRIM);
  mason.turned("trim", TRIM, spot, [[reach, gallery - 1.4], [reach * 1.12, gallery - 0.9], [reach * 1.14, gallery - 0.8], [reach * 1.3, gallery - 0.3], [reach * 1.34, gallery], [reach * 1.34, gallery + 1.05], [reach * 1.26, gallery + 1.05], [reach * 1.26, gallery + 0.05], [0, gallery + 0.05]], sides, false, turn);
  const lantern = wide * 0.3, cap = base + tall * 0.9;
  mason.turned("ashlar", STONE, spot, [[lantern, gallery], [lantern, cap - 0.3], [lantern * 1.25, cap], [lantern * 1.25, cap + 0.2], [lantern, cap + 0.25]], 8, false);
  for (const { from, to, outer, length } of sidesOf(manySided(spot, lantern * 2.04, 4))) mason.wall("metal", DARK_ROOM, between(from, to, 0.3), between(from, to, 0.7), outer, gallery + 0.1, gallery + Math.min(2.2, length * 1.4));
  leadDome(mason, spot, cap + 0.2, lantern * 0.98, tall * 0.075, false, LEAD);
  const top = cap + 0.2 + tall * 0.075;
  mason.turned("gold", [1, 1, 1], spot, [[0.12, top - 0.1], [0.05, top + 0.3], [0.14, top + 0.5], [0.03, top + 0.8]], 6);
  crescent(mason, spot, top + 1.05, 0.28, 8);
}
