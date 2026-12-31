/** What stands and lies in the streets. Written by tools/build_streets.py. */
export type SurfaceKind = "asphalt" | "sidewalk" | "stone" | "path";
/** Bare stone, red and white (no stopping), blue and white (paid parking), red and yellow (bus stop), black and white (island). */
export type KerbPaint = 0 | 1 | 2 | 3 | 4;

/** A place on the ground; `turn` is the angle of its front in the x-z plane. */
export interface Spot { x: number; z: number; turn: number }

export interface SurfaceBlock { xz: Float32Array; index: Uint16Array<ArrayBuffer> }

/** A painted line; `dash` is metres of paint and of gap, 0 and 0 for a solid line. */
export interface Stroke { dash: readonly [paint: number, gap: number]; wide: number; line: Float32Array }
export type Way = "left" | "right" | "straight";
/** The place where one direction of a road waits for the lights. `turn` is the direction of travel. */
export interface StopLine extends Spot { road: number; isReversed: boolean; /** Metres from where the direction enters the road. */ at: number; node: number; wide: number; hasArm: boolean; /** Metres from the middle of the line to its post on the right, or null without room for one. */ post: number | null }
export type SignKind = 301 | 306 | 402;
export interface Crossing extends Spot { /** From kerb to kerb. */ wide: number; /** Along the road. */ deep: number; hasLights: boolean; /** The stop line whose lights this crossing follows. */ stopLine: number | null; /** Whether the left and the right end reach a pavement. */ ends: readonly [boolean, boolean] }

export interface StreetDetails {
  surfaces: Record<SurfaceKind, readonly SurfaceBlock[]>;
  kerbs: readonly { paint: KerbPaint; line: Float32Array }[];
  /** Lines, arrows, stop lines and signs follow the official guide, see docs/road-rules.md. They are not a survey. */
  strokes: readonly Stroke[];
  arrows: readonly (Spot & { ways: readonly Way[]; scale: number })[];
  stopLines: readonly StopLine[];
  /** Where a driver waits while people are on a crossing. */
  yields: readonly { road: number; isReversed: boolean; at: number; crossing: number }[];
  signs: readonly (Spot & { kind: SignKind })[];
  bays: readonly Spot[];
  crossings: readonly Crossing[];
  /** Road nodes that have traffic lights. */
  signals: readonly number[];
  walls: readonly { kind: "wall" | "city_wall" | "fence"; line: Float32Array }[];
  rails: readonly Float32Array[];
  /** For each of the rails, how far along it the trams stop. */
  railStops: readonly (readonly number[])[];
  /** Light-rail platforms: the edge at the track and the one behind it, point by point. */
  platforms: readonly { inner: Float32Array; outer: Float32Array; name: string | null }[];
  stops: readonly (Spot & { name: string | null })[];
  benches: readonly Spot[];
  bins: readonly Spot[];
  recycling: readonly Spot[];
  taps: readonly Spot[];
  bollards: readonly Spot[];
  /** The next three are placed for looks: the open data has only 8 lamps and no parked cars. */
  lamps: readonly (Spot & { low: boolean })[];
  parked: readonly Spot[];
  streetTrees: Float32Array;
}

type RawSpot = [x: number, z: number, turn: number];
type PointKind = "benches" | "bins" | "recycling" | "taps" | "bollards" | "parked" | "bays";

export interface RawStreet extends Record<PointKind, RawSpot[]> {
  step: number;
  /** Where the corners of the surfaces are counted from, in metres. Missing in older files, which count from the origin. */
  corner?: [x: number, z: number];
  surfaces: Record<SurfaceKind, { xz: string; index: string }[]>;
  kerbs: { paint: KerbPaint; line: number[] }[];
  crossings: [...RawSpot, wide: number, deep: number, hasLights: 0 | 1, stopLine: number, ends: number][];
  strokes: { dash: [number, number]; wide: number; line: number[] }[];
  arrows: [...RawSpot, ways: string, scale: number][];
  stopLines: { road: number; back: boolean; at: number; node: number; x: number; z: number; turn: number; wide: number; arm: boolean; post: number | null }[];
  yields: [road: number, back: 0 | 1, at: number, crossing: number][];
  signs: [...RawSpot, kind: SignKind][];
  signals: number[];
  walls: { kind: "wall" | "city_wall" | "fence"; line: number[] }[];
  rails: number[][];
  railStops: number[][];
  platforms: { inner: number[]; outer: number[]; name: string | null }[];
  stops: { at: RawSpot; name: string | null }[];
  lamps: [...RawSpot, low: 0 | 1][];
  streetTrees: number[];
}

const bytes = (text: string): ArrayBuffer => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0)).buffer;
const toSpot = ([x, z, turn]: readonly number[]): Spot => ({ x, z, turn });
const scaled = (values: ArrayLike<number>, by: number): Float32Array => Float32Array.from(values, (value) => value * by);

export function parseStreet(raw: RawStreet): StreetDetails {
  const surface = (kind: SurfaceKind): SurfaceBlock[] => raw.surfaces[kind].map((block) => ({
    xz: Float32Array.from(new Int16Array(bytes(block.xz)), (value, i) => value * raw.step + (raw.corner?.[i % 2] ?? 0)), index: new Uint16Array(bytes(block.index)),
  }));
  const spots = (kind: PointKind): Spot[] => raw[kind].map(toSpot);
  return {
    surfaces: { asphalt: surface("asphalt"), sidewalk: surface("sidewalk"), stone: surface("stone"), path: surface("path") },
    kerbs: raw.kerbs.map(({ paint, line }) => ({ paint, line: scaled(line, 0.05) })),
    crossings: raw.crossings.map(([x, z, turn, wide, deep, hasLights, stopLine, ends]) => ({
      x, z, turn, wide, deep, hasLights: hasLights === 1, stopLine: stopLine < 0 ? null : stopLine, ends: [ends % 2 === 1, ends > 1] as const,
    })),
    strokes: raw.strokes.map(({ dash, wide, line }) => ({ dash, wide, line: scaled(line, 0.01) })),
    arrows: raw.arrows.map(([x, z, turn, ways, scale]) => ({ x, z, turn, ways: ways.split("+") as Way[], scale })),
    stopLines: raw.stopLines.map(({ back, arm, ...rest }) => ({ ...rest, isReversed: back, hasArm: arm })),
    yields: raw.yields.map(([road, back, at, crossing]) => ({ road, isReversed: back === 1, at, crossing })),
    signs: raw.signs.map(([x, z, turn, kind]) => ({ x, z, turn, kind })),
    signals: raw.signals,
    walls: raw.walls.map(({ kind, line }) => ({ kind, line: scaled(line, 0.1) })),
    rails: raw.rails.map((line) => scaled(line, 0.1)), railStops: raw.railStops,
    platforms: raw.platforms.map(({ inner, outer, name }) => ({ inner: scaled(inner, 0.1), outer: scaled(outer, 0.1), name })),
    stops: raw.stops.map(({ at, name }) => ({ ...toSpot(at), name })),
    benches: spots("benches"), bins: spots("bins"), recycling: spots("recycling"), taps: spots("taps"), bollards: spots("bollards"),
    lamps: raw.lamps.map((row) => ({ ...toSpot(row), low: row[3] === 1 })),
    parked: spots("parked"), bays: spots("bays"), streetTrees: scaled(raw.streetTrees, 0.1),
  };
}
