import type { Area } from "./areas";
import { dataFile, insidePage } from "./pageFiles";
import { parseStreet, type RawStreet, type StreetDetails } from "./streetData";
import { parseTrees, type RawTrees, type TreeKind, type TreeMesh } from "./treeData";

/** Shapes of the files written by tools/build_scene.py. Lengths there are in decimetres. */
export type Provenance = "mapped" | "estimate";

export interface Building {
  id: string;
  /** x, z pairs in metres. */
  ring: Float32Array;
  holes: readonly Float32Array[];
  /** Lowest and mean ground level under the outline. */
  base: number;
  ground: number;
  height: number;
  heightFrom: Provenance;
  floors: number;
  floorsFrom: Provenance;
  areaM2: number;
  /** Outline found by software in aerial photos, not drawn by a mapper. */
  outlineByMachine: boolean;
  onSlope: boolean;
  centre: { x: number; z: number };
  name: string | null;
  street: string | null;
  use: string | null;
  /** Corners of a pitched roof, long side first. */
  hip: Float32Array | null;
}

export interface StreetLine {
  kind: "drive" | "walk" | "rail";
  width: number;
  line: Float32Array;
  name: string | null;
  /** Whether many people walk here. Left out, the width tells. */
  isBusy?: boolean;
}

export interface GroundArea {
  kind: "green" | "play" | "stone" | "plaza" | "parking" | "bare";
  ring: Float32Array;
}

export interface RoadPiece {
  from: number;
  to: number;
  lengthM: number;
  speedKmh: number;
  oneWay: boolean;
  /** Kerb to kerb. A typical value for the class of road, not a measured one. */
  width: number;
  roadClass: string;
  line: Float32Array;
}

export interface Terrain {
  minX: number;
  minZ: number;
  step: number;
  cols: number;
  rows: number;
  heights: Float32Array;
  /** Level ground that ends at a wall. It replaces the heights inside its outline, and a later plate lies on an earlier one. See tools/plates.py. */
  plates: readonly Plate[];
}
export interface Plate {
  name: "plaza" | "mount" | "platform" | "stairs"; ring: Float32Array;
  /** Height at `from`, which rises by `by` for each metre along x and z. */
  level: number; from: readonly [x: number, z: number]; by: readonly [x: number, z: number];
  minX: number; minZ: number; maxX: number; maxZ: number;
}

export interface City {
  terrain: Terrain;
  buildings: readonly Building[];
  lines: readonly StreetLine[];
  areas: readonly GroundArea[];
  roadNodes: readonly { id: number; x: number; z: number }[];
  roads: readonly RoadPiece[];
  trees: Float32Array;
  street: StreetDetails;
  treeMeshes: Record<TreeKind, TreeMesh>;
}

interface RawBuilding {
  id: string; ring: number[]; holes?: number[][]; base: number; ground: number; height: number; heightFrom: Provenance;
  floors: number; floorsFrom: Provenance; area: number; machine?: boolean; slope?: boolean; name?: string; street?: string; use?: string; hip?: number[];
}
interface RawLine { kind: StreetLine["kind"]; width: number; line: number[]; name?: string }
interface RawArea { kind: GroundArea["kind"]; ring: number[] }
interface RawEdge { from: number; to: number; m: number; kmh: number; oneWay: boolean; width: number; class: string; line: number[] }
interface RawBase {
  minX: number; minZ: number; step: number; cols: number; rows: number; heights: number[]; nodes: number[]; trees: number[]; plates?: RawPlate[];
}

const metres = (values: readonly number[]): Float32Array => Float32Array.from(values, (value) => value / 10);

interface RawPlate { name: Plate["name"]; level: number; ring: number[]; slope?: number[] }
function toPlate({ name, level, ring: raw, slope = [0, 0, 0, 0] }: RawPlate): Plate {
  const ring = metres(raw), xs = ring.filter((_, i) => i % 2 === 0), zs = ring.filter((_, i) => i % 2 === 1);
  return { name, level: level / 10, from: [slope[0], slope[1]], by: [slope[2], slope[3]], ring, minX: Math.min(...xs), minZ: Math.min(...zs), maxX: Math.max(...xs), maxZ: Math.max(...zs) };
}

function centreOf(ring: Float32Array): { x: number; z: number } {
  let twiceArea = 0, x = 0, z = 0;
  const [x0, z0] = ring;
  for (let i = 0; i < ring.length; i += 2) {
    const next = (i + 2) % ring.length;
    const ax = ring[i] - x0, az = ring[i + 1] - z0, bx = ring[next] - x0, bz = ring[next + 1] - z0;
    const cross = ax * bz - bx * az;
    twiceArea += cross;
    x += (ax + bx) * cross;
    z += (az + bz) * cross;
  }
  return { x: x0 + x / (3 * twiceArea), z: z0 + z / (3 * twiceArea) };
}

function toBuilding(raw: RawBuilding): Building {
  const ring = metres(raw.ring);
  return {
    id: raw.id, ring, holes: (raw.holes ?? []).map(metres), base: raw.base / 10, ground: raw.ground / 10,
    height: raw.height / 10, heightFrom: raw.heightFrom, floors: raw.floors, floorsFrom: raw.floorsFrom, areaM2: raw.area,
    outlineByMachine: raw.machine ?? false,
    onSlope: raw.slope ?? false, centre: centreOf(ring), name: raw.name ?? null, street: raw.street ?? null,
    use: raw.use ?? null, hip: raw.hip ? metres(raw.hip) : null,
  };
}

export function parseCity(files: {
  base: RawBase[]; buildings: RawBuilding[]; lines: RawLine[]; areas: RawArea[]; edges: RawEdge[]; street: RawStreet; trees: RawTrees | null;
}, treeMeshes: City["treeMeshes"] | null = null): City {
  const [base] = files.base, meshes = treeMeshes ?? (files.trees && parseTrees(files.trees));
  if (!meshes) throw new Error("The shapes of the trees are missing.");
  const { minX, minZ, step, cols, rows } = base;
  const nodes = metres(base.nodes);
  return {
    terrain: { minX, minZ, step, cols, rows, heights: metres(base.heights), plates: (base.plates ?? []).map(toPlate) },
    buildings: files.buildings.map(toBuilding),
    lines: files.lines.map((raw) => ({ kind: raw.kind, width: raw.width, line: metres(raw.line), name: raw.name ?? null })),
    areas: files.areas.map((raw) => ({ kind: raw.kind, ring: metres(raw.ring) })),
    roadNodes: Array.from({ length: nodes.length / 2 }, (_, id) => ({ id, x: nodes[id * 2], z: nodes[id * 2 + 1] })),
    roads: files.edges.map((raw) => ({
      from: raw.from, to: raw.to, lengthM: raw.m, speedKmh: raw.kmh, oneWay: raw.oneWay,
      width: raw.width, roadClass: raw.class, line: metres(raw.line),
    })),
    trees: metres(base.trees),
    street: parseStreet(files.street),
    treeMeshes: meshes,
  };
}

const FILE_NAMES = ["base", "buildings", "lines", "areas", "edges", "street"] as const;

/** Reads the files of one area. The shapes of the trees are the same everywhere and lie beside the first one. */
export async function loadCity({ folder, bytes }: Area, treeMeshes: City["treeMeshes"] | null, onProgress: (share: number) => void = () => undefined): Promise<City> {
  let received = 0;
  const load = async (name: string): Promise<unknown> => {
    const inside = insidePage(name);
    if (inside !== null) return inside;
    const response = await fetch(dataFile(name));
    if (!response.ok || !response.body) throw new Error(`Could not load ${name}.json (${response.status})`);
    const reader = response.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      chunks.push(part.value);
      received += part.value.length;
      onProgress(Math.min(received / bytes, 1));
    }
    return JSON.parse(await new Blob(chunks).text());
  };
  const [trees, ...files] = await Promise.all([treeMeshes ? null : load("trees"), ...FILE_NAMES.map((name) => load(folder + name))]);
  const [base, buildings, lines, areas, edges, street] = files;
  return parseCity({ base, buildings, lines, areas, edges, street, trees } as Parameters<typeof parseCity>[0], treeMeshes);
}

const WORSHIP: ReadonlySet<string> = new Set(["church", "cathedral", "chapel", "monastery", "mosque", "synagogue", "religious"]);
/** Churches, mosques and synagogues: no balconies on them, and no invented bills, also where the map has no name for them. */
export const isWorship = ({ use }: Building): boolean => use !== null && use !== undefined && WORSHIP.has(use);
