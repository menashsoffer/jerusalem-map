import type { Terrain } from "../data/cityData";
import { groundAt } from "../scene/terrain";
import { areaOf, DARK_ROOM, type Mason, type Opening, type Rgb, type Spot } from "./mason";
import { between, findTowers, inward, lengthOf, move, PLATFORM_FLOOR, platformTop, SLOPE, slopePieces, THICK_M } from "./oldCityGround";

/**
 * The wall of the Old City, its gates and the citadel, in city coordinates: "along" is x, "out" is z and heights are levels.
 * The lines are mapped. The wall is 12 m high on average and 2.5 m thick; see docs/landmarks.md for the rest.
 */
const STONE: Rgb = [0.93, 0.84, 0.68], WALK: Rgb = [0.7, 0.63, 0.51], TRIM: Rgb = [0.82, 0.74, 0.6];
export const WALL_M = 12;
/** Measured on the tower of Jaffa Gate. */
const MERLON = { wide: 2.28, gap: 0.56, tall: 1.14, thick: 0.7 };
const PARAPET_M = 0.9, PIECE_M = 13;
/** A gate in a longer edge than this gets a piece of its own, and the wall beside it follows the ground. */
const LONG_EDGE_M = 40, GATE_PIECE_M = 13;

export type GateName = "damascusGate" | "newGate" | "jaffaGate" | "zionGate" | "dungGate" | "goldenGate" | "lionsGate" | "herodsGate";
export interface Gate { name: GateName; x: number; z: number }
/** An opening that people walk through: its middle, the way through it, its width, and how far it goes in. */
export interface Passage { x: number; z: number; into: Spot; wide: number; deep: number }

interface Edge { a: Spot; b: Spot; /** Level of the walls between the battlements. */ level: number; gate?: GateGap; /** Arches that were walled up. */ blind?: readonly Opening[]; hasFinials?: boolean }
interface GateGap {
  at: number; wide: number; tall: number; floor: number;
  /** The deep arch around the door. Without one the opening itself is an arch. */
  arch: { wide: number; tall: number } | null;
  /** One can walk through. Otherwise the passage is a dark recess. */
  isOpen: boolean;
}
const NICHE_M = 0.9;

/** Draws walls with a walk and battlements along edges that follow each other. */
export function rampart(mason: Mason, terrain: Terrain, edges: readonly Edge[], isClosed: boolean): void {
  const count = edges.length;
  /** Where the inner side turns at the start of an edge. */
  const turn = (i: number): Spot => {
    const here = inward(edges[i % count].a, edges[i % count].b), before = i === 0 && !isClosed ? here : i === count && !isClosed ? inward(edges[count - 1].a, edges[count - 1].b) : inward(edges[(i + count - 1) % count].a, edges[(i + count - 1) % count].b);
    const own = i === count && !isClosed ? before : here, sum: Spot = [own[0] + before[0], own[1] + before[1]], stretch = 2 / Math.max(0.7, sum[0] ** 2 + sum[1] ** 2);
    return [sum[0] * stretch, sum[1] * stretch];
  };
  edges.forEach(({ a, b, level, gate, blind, hasFinials }, i) => {
    const length = lengthOf(a, b), into = inward(a, b), outer = move(between(a, b, 0.5), into, -9), ta = turn(i), tb = turn(i + 1), walk = level - PARAPET_M;
    const foot = Math.min(...[a, b, ...[1, 3.5].flatMap((out) => [move(a, into, -out), move(b, into, -out)]), move(a, ta, THICK_M), move(b, tb, THICK_M)].map(([x, z]) => groundAt(terrain, x, z))) - 2.5;
    const openings: Opening[] = [];
    if (gate) openings.push(gate.arch
      ? { at: gate.at, sill: gate.floor, wide: gate.arch.wide, tall: gate.arch.tall, head: "pointed", deep: NICHE_M, fill: gate.isOpen ? "none" : "stone", surround: 0.55 }
      : { at: gate.at, sill: gate.floor, wide: gate.wide, tall: gate.tall, head: "round", deep: THICK_M, fill: "none", surround: 0.5 });
    else if (blind) openings.push(...blind);
    else if (length > 5.5) openings.push({ at: length * 0.5, sill: level - 3.4, wide: 0.17, tall: 1.5, deep: 0.5, fill: "dark", hasSill: false });
    mason.wall("rampart", STONE, a, b, outer, foot, level, openings, TRIM);
    if (gate?.arch) {
      // The back of the niche with its lintel, and doors that stand open.
      const middle = between(a, b, gate.at / length), step: Spot = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], half = gate.wide / 2, back = move(middle, into, NICHE_M - 0.04), reach = gate.arch.wide / 2 + 0.05;
      if (gate.isOpen) mason.wall("rampart", STONE, move(back, step, -reach), move(back, step, reach), outer, gate.floor, gate.floor + gate.arch.tall, [{ at: reach, sill: gate.floor, wide: gate.wide, tall: gate.tall, deep: THICK_M - NICHE_M, fill: "none" }], TRIM);
      else mason.wall("metal", DARK_ROOM, move(back, step, -half), move(back, step, half), outer, gate.floor, gate.floor + gate.tall);
      mason.wall("trim", TRIM, move(move(back, step, -half - 0.35), into, -0.12), move(move(back, step, half + 0.35), into, -0.12), outer, gate.floor + gate.tall, gate.floor + gate.tall + 0.62);
      for (const side of [-1, 1]) mason.wall("metal", [0.12, 0.13, 0.1], move(move(back, step, half * side), into, -0.7), move(back, step, half * side * 0.9), middle, gate.floor, gate.floor + gate.tall - 0.1);
    }
    const ia = move(a, ta, THICK_M), ib = move(b, tb, THICK_M), pa = move(a, ta, MERLON.thick), pb = move(b, tb, MERLON.thick), innerLength = lengthOf(ia, ib);
    // The inner face starts later where the wall turns, so the same spot has another place on it.
    const innerAt = (at: number): number => at - ((ia[0] - a[0]) * (b[0] - a[0]) + (ia[1] - a[1]) * (b[1] - a[1])) / length;
    if (innerLength > 0.3 && (ib[0] - ia[0]) * (b[0] - a[0]) + (ib[1] - ia[1]) * (b[1] - a[1]) > 0) {
      mason.wall("rampart", STONE, ia, ib, move(between(ia, ib, 0.5), into, 9), foot, walk, gate?.isOpen ? [{ at: innerAt(gate.at), sill: gate.floor, wide: gate.wide, tall: gate.tall, head: gate.arch ? "flat" : "round", deep: 0.01, fill: "none" }] : [], TRIM);
      mason.face("trim", WALK, [[pa[0], walk, pa[1]], [pb[0], walk, pb[1]], [ib[0], walk, ib[1]], [ia[0], walk, ia[1]]], [0, 1, 0]);
    }
    mason.wall("rampart", STONE, pa, pb, move(between(pa, pb, 0.5), into, 9), walk, level);
    mason.face("trim", WALK, [[a[0], level, a[1]], [b[0], level, b[1]], [pb[0], level, pb[1]], [pa[0], level, pa[1]]], [0, 1, 0]);
    // The step between two pieces of different height.
    for (const [spot, miter, sign] of [[a, ta, -1], [b, tb, 1]] as const) {
      const along: Spot = [((b[0] - a[0]) / length) * sign, ((b[1] - a[1]) / length) * sign], front = move(spot, miter, MERLON.thick), end = move(spot, miter, THICK_M), low = foot;
      mason.face("rampart", STONE, [[spot[0], low, spot[1]], [front[0], low, front[1]], [front[0], level, front[1]], [spot[0], level, spot[1]]], [along[0], 0, along[1]]);
      mason.face("rampart", STONE, [[front[0], low, front[1]], [end[0], low, end[1]], [end[0], walk, end[1]], [front[0], walk, front[1]]], [along[0], 0, along[1]]);
    }
    battlements(mason, a, b, into, level, hasFinials ?? false);
  });
}

function battlements(mason: Mason, a: Spot, b: Spot, into: Spot, level: number, hasFinials: boolean): void {
  const length = lengthOf(a, b), count = Math.max(1, Math.round((length + MERLON.gap) / (MERLON.wide + MERLON.gap))), pitch = (length + MERLON.gap) / count, step: Spot = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  for (let i = 0; i < count; i++) {
    const from = move(a, step, i * pitch), to = move(a, step, Math.min(length, (i + 1) * pitch - MERLON.gap)), ring: Spot[] = [from, to, move(to, into, MERLON.thick), move(from, into, MERLON.thick)];
    mason.prism("rampart", STONE, ring, level, level + MERLON.tall);
    if (!hasFinials) continue;
    const middle = move(between(from, to, 0.5), into, MERLON.thick / 2);
    mason.prism("rampart", STONE, [move(from, step, 0.55), move(to, step, -0.55), move(move(to, step, -0.55), into, MERLON.thick), move(move(from, step, 0.55), into, MERLON.thick)], level + MERLON.tall, level + MERLON.tall + 0.4);
    mason.turned("rampart", STONE, middle, [[0.34, level + MERLON.tall + 0.4], [0.3, level + MERLON.tall + 0.9], [0.36, level + MERLON.tall + 1], [0, level + MERLON.tall + 1.6]], 6, false);
  }
}

/** A stone box that hangs from the wall, open below, from which the gate was defended. */
function machicolation(mason: Mason, spot: Spot, into: Spot, level: number): void {
  const step: Spot = [-into[1], into[0]], half = 0.95, out = 0.95, corner = (across: number, away: number): Spot => move(move(spot, step, across), into, -away);
  const ring = [corner(-half, 0), corner(half, 0), corner(half, out), corner(-half, out)];
  mason.prism("rampart", STONE, ring, level - 2.1, level + 0.5);
  mason.floor("metal", DARK_ROOM, ring, level - 2.1, false);
  for (const across of [-0.75, -0.25, 0.25, 0.75]) {
    for (const [away, low] of [[out - 0.1, 0.35], [out * 0.62, 0.7], [out * 0.34, 1.05]]) mason.prism("trim", TRIM, [corner(across - 0.13, 0), corner(across + 0.13, 0), corner(across + 0.13, away), corner(across - 0.13, away)], level - 2.1 - low, level - 2.1 - low + 0.35);
  }
}

/** A stretch of the wall, with the city on its inner side. `level` is the height of its top where the ground does not decide it. */
export interface WallPath { name: string; spots: readonly Spot[]; gates: readonly Gate[]; level?: number }
/** The mapped wall as it is drawn. Each area of the map holds its own stretches. */
export interface WallPlan { paths: readonly WallPath[]; jaffaGate: readonly Spot[] | null; gates: readonly Gate[]; passages: readonly Passage[] }

const toSpots = (line: Float32Array): Spot[] => Array.from({ length: line.length / 2 }, (_, i): Spot => [line[i * 2], line[i * 2 + 1]]);
const NEW_GATE_SIZE = { wide: 6.2, tall: 6.8 }, ZION_DOOR = { wide: 3.1, tall: 4.6 }, JAFFA_DOOR = { wide: 3, tall: 4.9 };
const DAMASCUS_DOOR_M = 4.9;
const LIONS_DOOR = { wide: 4, tall: 5 }, HEROD_DOOR = { wide: 3.4, tall: 4.6 }, DUNG_GATE_SIZE = { wide: 5.6, tall: 5.6 };
/** The eastern half of Damascus Gate, mapped in the next area, and the place behind it where the two areas meet. */
const DAMASCUS_SEAM: Spot = [1292.2, 127.8], DAMASCUS_EAST: readonly Spot[] = [DAMASCUS_SEAM, [1284.2, 134.7], [1278.3, 128.1], [1268.4, 136.9], [1272.3, 141.2]];
const NEW_GATE: Spot = [870.4, 409.7], ZION_GATE: Spot = [1189, 1121.5], DUNG_GATE: Spot = [1627.2, 905.9], GOLDEN_GATE: Spot = [1916, 446.6], LIONS_GATE: Spot = [1892.2, 237.9], HERODS_GATE: Spot = [1578.7, -1.3];
/** Corners of the outer wall of the Old City where the stretches of the eastern area meet. */
const SOUTH_START: Spot = [1298.6, 1116.7], MOUNT_SOUTH: Spot = [1780.6, 793.2], MOUNT_EAST: Spot = [1947.2, 766.7], MOUNT_NORTH: Spot = [1899.7, 299.4];
/** Top of the walls of the Temple Mount above the ground inside them, without the battlements. An estimate from photos. */
const MOUNT_PARAPET_M = 2.5;

export function planWall(lines: readonly Float32Array[], terrain: Terrain): WallPlan | null {
  const paths = lines.map(toSpots);
  return planWestern(paths) ?? planEastern(paths, terrain);
}

function through({ spots }: WallPath, { x, z }: Gate, wide: number, deep = THICK_M): Passage {
  const { edge } = edgeNear(spots, [x, z]);
  return { x, z, into: inward(spots[edge], spots[edge + 1]), wide, deep };
}

/** From Damascus Gate past Jaffa Gate to Mount Zion. */
function planWestern(lines: readonly (readonly Spot[])[]): WallPlan | null {
  const jaffaGate = lines.find((path) => path.length === 4), long = lines.filter((path) => path.length > 8).sort((a, b) => a[0][1] - b[0][1]);
  if (!jaffaGate || long.length !== 2) return null;
  const [mapped, southMapped] = long, axis = between(mapped[1], DAMASCUS_EAST[4], 0.5);
  const damascusGate: Gate = { name: "damascusGate", x: axis[0], z: axis[1] }, newGate: Gate = { name: "newGate", x: NEW_GATE[0], z: NEW_GATE[1] }, zionGate: Gate = { name: "zionGate", x: ZION_GATE[0], z: ZION_GATE[1] };
  // The mapped line begins on the axis of the gate, where the lines of the two areas meet.
  const north: WallPath = { name: "north", spots: [...DAMASCUS_EAST, ...mapped.slice(1)].filter((spot) => lengthOf(spot, NEW_GATE) > 0.6), gates: [damascusGate, newGate] };
  // The first corners of the southern line are the outer wall of the citadel, which is drawn from its own outline.
  const south: WallPath = { name: "south", spots: southMapped.slice(southMapped.findIndex(([x, z]) => x > 1028 && z > 826)), gates: [zionGate] };
  const middle = between(jaffaGate[0], jaffaGate[1], 0.5), exit = between(jaffaGate[3], jaffaGate[0], JAFFA_EXIT);
  return {
    paths: [north, south], jaffaGate, gates: [damascusGate, newGate, { name: "jaffaGate", x: middle[0], z: middle[1] }, zionGate],
    passages: [
      through(north, newGate, NEW_GATE_SIZE.wide), through(south, zionGate, ZION_DOOR.wide),
      { x: middle[0], z: middle[1], into: inward(jaffaGate[0], jaffaGate[1]), wide: JAFFA_DOOR.wide, deep: THICK_M }, { x: exit[0], z: exit[1], into: inward(jaffaGate[3], jaffaGate[0]), wide: JAFFA_DOOR.wide, deep: THICK_M },
    ],
  };
}

/** The mapped line between two corners, turned so that it begins at the first. */
function lineBetween(lines: readonly (readonly Spot[])[], from: Spot, to: Spot): readonly Spot[] | null {
  const isNear = (a: Spot, b: Spot): boolean => lengthOf(a, b) < 3;
  const found = lines.filter((path) => { const end = path[path.length - 1]; return (isNear(path[0], from) && isNear(end, to)) || (isNear(path[0], to) && isNear(end, from)); }).sort((a, b) => b.length - a.length)[0];
  return found ? (isNear(found[0], from) ? found : [...found].reverse()) : null;
}

/** From Mount Zion past the Temple Mount and Lions' Gate to Damascus Gate. */
function planEastern(lines: readonly (readonly Spot[])[], terrain: Terrain): WallPlan | null {
  const south = lineBetween(lines, SOUTH_START, MOUNT_SOUTH), mountSouth = lineBetween(lines, MOUNT_SOUTH, MOUNT_EAST), mountEast = lineBetween(lines, MOUNT_EAST, MOUNT_NORTH), north = lineBetween(lines, MOUNT_NORTH, [1264.5, 148.2]);
  const mount = terrain.plates.find(({ name }) => name === "mount");
  if (!south || !mountSouth || !mountEast || !north || !mount) return null;
  const gate = (name: GateName, [x, z]: Spot): Gate => ({ name, x, z });
  const dungGate = gate("dungGate", DUNG_GATE), goldenGate = gate("goldenGate", GOLDEN_GATE), lionsGate = gate("lionsGate", LIONS_GATE), herodsGate = gate("herodsGate", HERODS_GATE);
  const seam = north.findIndex((spot) => lengthOf(spot, DAMASCUS_EAST[1]) < 1);
  const paths: WallPath[] = [
    // Corners inside an opening would cut it in two.
    { name: "south east", spots: south.filter((spot) => lengthOf(spot, DUNG_GATE) > 7), gates: [dungGate] },
    { name: "mount", spots: [...mountSouth, ...mountEast.slice(1)], gates: [goldenGate], level: mount.level + MOUNT_PARAPET_M },
    { name: "north east", spots: [...north.slice(0, seam < 0 ? undefined : seam), DAMASCUS_SEAM].filter((spot) => lengthOf(spot, LIONS_GATE) > 3), gates: [lionsGate, herodsGate] },
  ];
  return {
    paths, jaffaGate: null, gates: [dungGate, goldenGate, lionsGate, herodsGate],
    passages: [through(paths[0], dungGate, DUNG_GATE_SIZE.wide), through(paths[2], lionsGate, LIONS_DOOR.wide), through(paths[2], herodsGate, HEROD_DOOR.wide, 8)],
  };
}

/** How far along the path the foot of `spot` lies, for the edge that comes nearest. */
function edgeNear(path: readonly Spot[], spot: Spot): { edge: number; at: number } {
  let best = { edge: 0, at: 0 }, distance = Infinity;
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]], length = lengthOf(a, b), at = Math.min(length, Math.max(0, ((spot[0] - a[0]) * (b[0] - a[0]) + (spot[1] - a[1]) * (b[1] - a[1])) / (length || 1)));
    const away = lengthOf(move(a, [(b[0] - a[0]) / length, (b[1] - a[1]) / length], at), spot);
    if (away < distance) [best, distance] = [{ edge: i, at }, away];
  }
  return best;
}

/** How the opening of each gate is cut into the wall. Jaffa Gate has a tower of its own. */
function gapOf({ name }: Gate, at: number, floor: number): GateGap {
  switch (name) {
    case "damascusGate": return { at, wide: DAMASCUS_DOOR_M, tall: 6, arch: { wide: 6.9, tall: 10.4 }, isOpen: false, floor: floor + 0.1 };
    case "newGate": return { at, ...NEW_GATE_SIZE, arch: null, isOpen: true, floor };
    case "dungGate": return { at, ...DUNG_GATE_SIZE, arch: null, isOpen: true, floor };
    case "lionsGate": return { at, ...LIONS_DOOR, arch: { wide: 5.2, tall: 8 }, isOpen: true, floor };
    case "herodsGate": return { at, ...HEROD_DOOR, arch: { wide: 5, tall: 7.6 }, isOpen: true, floor };
    default: return { at, ...ZION_DOOR, arch: { wide: 4.5, tall: 7.4 }, isOpen: true, floor };
  }
}

export function buildWall(masonFor: (part: string) => Mason, terrain: Terrain, plan: WallPlan): void {
  const level = ([x, z]: Spot): number => groundAt(terrain, x, z);
  for (const { name, spots: path, gates, level: fixed } of plan.paths) {
    const towers = findTowers(path), damascus = gates.find((gate) => gate.name === "damascusGate");
    const gateEdges = new Map(gates.map((gate) => { const { edge, at } = edgeNear(path, [gate.x, gate.z]); return [edge, { gate, at }] as const; }));
    // The top follows the ground in steps, as the real one does.
    const starts = path.map((_, i) => path.slice(1, i + 1).reduce((sum, spot, k) => sum + lengthOf(path[k], spot), 0));
    const sampleAt = (metres: number): number => {
      const i = Math.max(0, Math.min(path.length - 2, starts.findLastIndex((start) => start <= metres)));
      // Just outside, because the ground within can be a terrace that the wall holds up.
      return level(move(between(path[i], path[i + 1], Math.min(1, Math.max(0, (metres - starts[i]) / (lengthOf(path[i], path[i + 1]) || 1)))), inward(path[i], path[i + 1]), -0.3));
    };
    const topAt = (metres: number): number => {
      if (fixed !== undefined) return fixed;
      let sum = 0;
      for (let shift = -32; shift <= 32; shift += 8) sum += sampleAt(metres + shift);
      return Math.round((sum / 9 + WALL_M - MERLON.tall) / 0.55) * 0.55;
    };
    const towerTop = ([from, to]: readonly [number, number]): number => topAt(starts[from] + (starts[to] - starts[from]) / 2) + (fixed === undefined ? 1.1 : 0.8);
    let edges: Edge[] = [], part = 0;
    const flush = (): void => {
      if (edges.length > 0) rampart(masonFor(`${name} ${part}`), terrain, edges, false);
      edges = [];
      part += 1;
    };
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [path[i], path[i + 1]], length = lengthOf(a, b);
      const stretch = (from: number, to: number): void => {
        const count = Math.max(1, Math.round((to - from) / PIECE_M)), at = (k: number): number => from + ((to - from) * k) / count;
        for (let k = 0; k < count; k++) edges.push({ a: between(a, b, at(k) / length), b: between(a, b, at(k + 1) / length), level: topAt(starts[i] + at(k + 0.5)) });
      };
      const tower = towers.find(([from, to]) => i >= from && i < to), special = gateEdges.get(i);
      if (damascus && i < 9) {
        const top = level([damascus.x, damascus.z]) + (tower ? 15.6 : 14.6);
        edges.push({ a, b, level: i === 0 ? top - 3 : top, hasFinials: i > 0, gate: special && gapOf(special.gate, special.at, level([special.gate.x, special.gate.z]) - 0.2) });
        continue;
      }
      if (special?.gate.name === "goldenGate") {
        const top = topAt(0) + 0.8, sill = top - 10.4;
        edges.push({ a, b, level: top, blind: [-0.26, 0.26].map((shift) => ({ at: special.at + shift * length, sill, wide: length * 0.3, tall: 7, head: "round", deep: 0.7, fill: "stone", surround: 0.6 })) });
        continue;
      }
      if (special) {
        const spot: Spot = [special.gate.x, special.gate.z], floor = level(spot) - 0.2, top = Math.max(tower ? towerTop(tower) : topAt(starts[i] + special.at), floor + 10.2);
        const from = length > LONG_EDGE_M ? Math.max(0, special.at - GATE_PIECE_M / 2) : 0, to = length > LONG_EDGE_M ? Math.min(length, special.at + GATE_PIECE_M / 2) : length;
        if (from > 0) stretch(0, from);
        edges.push({ a: between(a, b, from / length), b: between(a, b, to / length), level: top, gate: gapOf(special.gate, special.at - from, floor) });
        if (to < length) stretch(to, length);
        if (special.gate.name === "lionsGate") lions(masonFor(`${name} ${part}`), spot, inward(a, b), floor + 6.2);
        if (special.gate.name === "lionsGate") machicolation(masonFor(`${name} ${part}`), spot, inward(a, b), top);
        continue;
      }
      if (tower) {
        edges.push({ a, b, level: towerTop(tower) });
        continue;
      }
      stretch(0, length);
      if (edges.length > 28) flush();
    }
    flush();
    towers.forEach((tower, i) => {
      const [from, to] = tower, ring = path.slice(from, to + 1), last = ring[ring.length - 1], into = inward(ring[0], last), mason = masonFor(`${name} towers ${Math.floor(i / 9)}`), back = move(between(ring[0], last, 0.5), into, 9);
      const top = damascus && to <= 9 ? level([damascus.x, damascus.z]) + 15.6 : towerTop(tower), gate = gates.find(({ name: gateName }) => gateName === "herodsGate" && [...gateEdges].some(([edge, { gate: own }]) => own.name === gateName && edge >= from && edge < to));
      mason.floor("trim", WALK, ring, top - PARAPET_M);
      // One leaves the tower of Herod's Gate through its back.
      const exit = gate ? [{ at: (gate.x - ring[0][0]) * into[1] * -1 + (gate.z - ring[0][1]) * into[0], sill: level([gate.x, gate.z]) - 0.2, wide: HEROD_DOOR.wide, tall: HEROD_DOOR.tall, deep: 0.4, fill: "none" as const }] : [];
      mason.wall("rampart", STONE, ring[0], last, back, level(move(ring[0], into, 1)) - 3, top - PARAPET_M, exit, TRIM);
    });
    if (damascus) {
      const mason = masonFor("north towers 0"), top = level([damascus.x, damascus.z]) + 14.6, face = inward(path[4], path[5]);
      machicolation(mason, [damascus.x, damascus.z], face, top);
      for (const spot of [path[3], path[6]]) machicolation(mason, spot, face, top + 0.6);
    }
  }
  if (plan.jaffaGate) buildJaffaGate(masonFor("jaffa gate"), terrain, plan.jaffaGate);
}

/** The gatehouse behind the walled-up arches of the Golden Gate, with two low domes over its hall. */
export function buildGoldenGate(mason: Mason, outline: Float32Array, level: number, isFine: boolean): void {
  const ring = toSpots(outline), top = level + 6.2;
  mason.prism("rampart", STONE, ring, level - 0.4, top, { skin: "trim", tint: WALK });
  const [a, b, c, d] = ring;
  for (const share of [0.3, 0.7]) {
    const middle = between(between(a, b, 0.5), between(c, d, 0.5), share), drum = 3.6;
    mason.turned("ashlar", STONE, middle, [[drum, top - 0.1], [drum, top + 1.3], [drum * 1.05, top + 1.45]], isFine ? 20 : 10);
    mason.dome("trim", TRIM, middle, top + 1.4, drum, 2);
  }
  // Two arches on the side of the esplanade, walled up as well.
  const back = move(between(c, d, 0.5), inward(a, b), 9);
  mason.wall("rampart", STONE, move(c, inward(a, b), 0.05), move(d, inward(a, b), 0.05), back, level - 0.3, top - 0.4, [0.28, 0.72].map((share) => ({ at: lengthOf(c, d) * share, sill: level, wide: 4.4, tall: 5, head: "round" as const, deep: 0.5, fill: "stone" as const, surround: 0.5 })), TRIM);
}

/** Two pairs of big cats beside the arch, which gave the gate its name. */
function lions(mason: Mason, spot: Spot, into: Spot, level: number): void {
  const step: Spot = [-into[1], into[0]];
  for (const side of [-1, 1]) {
    for (const [from, to, low, high] of [[0, 0.85, 0.25, 0.62], [0.08, 0.2, 0, 0.3], [0.62, 0.74, 0, 0.3], [0.72, 1.06, 0.45, 0.85], [-0.28, 0.04, 0.5, 0.6]]) {
      const at = (across: number, away: number): Spot => move(move(spot, step, side * (3.4 + across)), into, -away);
      mason.prism("trim", TRIM, [at(from, 0), at(to, 0), at(to, 0.16), at(from, 0.16)], level + low, level + high);
    }
  }
}

const JAFFA_EXIT = 0.42;

function buildJaffaGate(mason: Mason, terrain: Terrain, ring: readonly Spot[]): void {
  const middle = between(ring[0], ring[1], 0.5), floor = groundAt(terrain, middle[0], middle[1]) - 0.1, level = floor + 12.3 - MERLON.tall, length = lengthOf(ring[0], ring[1]);
  rampart(mason, terrain, ring.map((a, i): Edge => ({
    a, b: ring[(i + 1) % ring.length], level, gate: i === 0 ? { at: length / 2, ...JAFFA_DOOR, arch: { wide: 4.35, tall: 7 }, isOpen: true, floor }
      // The way turns inside the tower and leaves through its side.
      : i === 3 ? { at: lengthOf(a, ring[0]) * JAFFA_EXIT, ...JAFFA_DOOR, arch: null, isOpen: true, floor } : undefined,
  })), true);
  mason.floor("trim", WALK, ring, level - PARAPET_M);
  mason.floor("trim", TRIM, ring, floor + 7.2, false);
  machicolation(mason, middle, inward(ring[0], ring[1]), level);
  machicolation(mason, between(ring[1], ring[2], 0.14), inward(ring[1], ring[2]), level);
}

/** Levels of the battlements in metres above the street by Jaffa Gate. Estimates from photos. */
const CITADEL = { curtain: 11.4, northWest: 13.4, phasael: 18.5, southWest: 13.6, east: 12.6 };
/** The great tower on Herod's foundations and the minaret, placed with the plan of the Ordnance Survey of 1865. */
const PHASAEL: readonly Spot[] = [[1070.6, 728.6], [1088.6, 720.9], [1094.6, 737.2], [1076.6, 744.9]];
const MINARET: Spot = [1025.9, 821.4];
export function buildCitadel(mason: Mason, terrain: Terrain, outline: Float32Array, street: number): void {
  const mapped = toSpots(outline), ring = areaOf(mapped) > 0 ? mapped.reverse() : mapped;
  const levelOf = (a: Spot, b: Spot): number => {
    const [x, z] = between(a, b, 0.5);
    if (x < 1030 && z < 745) return CITADEL.northWest;
    if (x < 1026 && z > 788) return CITADEL.southWest;
    if (x > 1064 && z > 762 || (x < 1064 && x > 1050 && z > 798)) return CITADEL.east;
    return CITADEL.curtain;
  };
  const edges = ring.flatMap((a, i): Edge[] => {
    const b = ring[(i + 1) % ring.length], count = Math.max(1, Math.round(lengthOf(a, b) / 16));
    return Array.from({ length: count }, (_, k) => ({ a: between(a, b, k / count), b: between(a, b, (k + 1) / count), level: street + levelOf(a, b) }));
  });
  rampart(mason, terrain, edges, true);
  const near = (spots: readonly Spot[]): Spot[] => spots.map((spot) => ring.reduce((best, corner) => (lengthOf(corner, spot) < lengthOf(best, spot) ? corner : best)));
  // Floors of the solid towers, between corners of the mapped outline and points of the old plan.
  const solid = (corners: Spot[], top: number): void => mason.prism("rampart", STONE, areaOf(corners) > 0 ? corners : corners.reverse(), street - 6, street + top - PARAPET_M, { skin: "trim", tint: WALK });
  solid(near([[1009.7, 732.4], [1018.1, 719.7], [1029.3, 725.8], [1025.4, 744]]), CITADEL.northWest);
  solid([...near([[1008.2, 789], [1005.9, 817.7], [1022.2, 820.9]]), [1026, 792]], CITADEL.southWest);
  solid([...near([[1077.9, 777.2], [1066.8, 777.1]]), [1068, 763], [1079.3, 763.4]], CITADEL.east);
  const great = areaOf(PHASAEL) > 0 ? [...PHASAEL].reverse() : [...PHASAEL], top = street + CITADEL.phasael;
  rampart(mason, terrain, great.map((a, i) => ({ a, b: great[(i + 1) % 4], level: top })), true);
  mason.floor("trim", WALK, great, top - PARAPET_M);
  mason.floor("trim", [0.62, 0.55, 0.43], ring, street - 0.6);
  buildMinaret(mason, street);
  buildPlatform(mason, terrain, street);
}

function buildMinaret(mason: Mason, street: number): void {
  const base = street + 14.6, [x, z] = MINARET, square: Spot[] = [[x - 2.7, z - 4.4], [x + 2.7, z - 4.4], [x + 2.7, z + 4.4], [x - 2.7, z + 4.4]];
  mason.prism("rampart", STONE, square, street - 9, base - 1.2, { skin: "trim", tint: WALK });
  mason.turned("ashlar", STONE, [x, z - 1.2], [[2.4, base - 1.2], [2.4, base], [1.95, base + 0.7]], 8, false, Math.PI / 8);
  const ribs = [2.2, 4.4, 6.6, 8.8].flatMap((up): [number, number][] => [[1.72, base + up - 0.12], [1.86, base + up - 0.06], [1.86, base + up + 0.1], [1.7, base + up + 0.16]]);
  mason.turned("ashlar", STONE, [x, z - 1.2], [[1.8, base + 0.7], ...ribs, [1.7, base + 9.6], [2.25, base + 10.2], [2.25, base + 10.45], [1.1, base + 10.5]], 16);
  mason.turned("ashlar", STONE, [x, z - 1.2], [[1.12, base + 10.45], [1.1, base + 12.9], [1.25, base + 13], [1.25, base + 13.2], [0.75, base + 14.4], [0.2, base + 15.3], [0, base + 15.5]], 14);
  mason.box("metal", DARK_ROOM, x - 0.35, x + 0.35, z - 1.2 - 1.14, z - 1.2 + 1.14, base + 10.5, base + 12.2);
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    mason.turned("metal", [0.1, 0.1, 0.1], [x + Math.cos(angle) * 2.14, z - 1.2 + Math.sin(angle) * 2.14], [[0.03, base + 10.4], [0.03, base + 11.5]], 4);
  }
  mason.turned("metal", [0.1, 0.1, 0.1], [x, z - 1.2], [[2.12, base + 11.45], [2.18, base + 11.5]], 14);
  mason.turned("metal", [0.12, 0.11, 0.09], [x, z - 1.2], [[0.05, base + 15.4], [0.16, base + 15.9], [0.04, base + 16.1], [0.02, base + 16.9]], 6);
}

function buildPlatform(mason: Mason, terrain: Terrain, street: number): void {
  const top = platformTop(street);
  for (const { p, q, away, footP, footQ } of slopePieces(terrain, street)) {
    mason.face("rampart", STONE, [[p[0], top, p[1]], [q[0], top, q[1]], footQ, footP], [away[0], SLOPE, away[1]]);
    mason.prism("rampart", STONE, [p, q, move(q, away, -0.6), move(p, away, -0.6)], top - 0.5, top + 0.7);
  }
  mason.floor("trim", WALK, PLATFORM_FLOOR, top + 0.02);
}
