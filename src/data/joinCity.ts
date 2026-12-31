import type { City, Terrain } from "./cityData";
import type { StreetDetails } from "./streetData";

function concat(a: Float32Array, b: Float32Array): Float32Array {
  const both = new Float32Array(a.length + b.length);
  both.set(a);
  both.set(b, a.length);
  return both;
}

/** One terrain over both. Where neither has ground, the nearest known height goes on. */
function joinTerrain(a: Terrain, b: Terrain): Terrain {
  const { step } = a, minX = Math.min(a.minX, b.minX), minZ = Math.min(a.minZ, b.minZ);
  const right = ({ minX: x, cols }: Terrain): number => x + (cols - 1) * step, bottom = ({ minZ: z, rows }: Terrain): number => z + (rows - 1) * step;
  const cols = Math.round((Math.max(right(a), right(b)) - minX) / step) + 1, rows = Math.round((Math.max(bottom(a), bottom(b)) - minZ) / step) + 1, heights = new Float32Array(cols * rows);
  const nearest = (terrain: Terrain, x: number, z: number): { height: number; away: number } => {
    const column = Math.min(Math.max(Math.round((x - terrain.minX) / step), 0), terrain.cols - 1), row = Math.min(Math.max(Math.round((z - terrain.minZ) / step), 0), terrain.rows - 1);
    return { height: terrain.heights[row * terrain.cols + column], away: Math.hypot(terrain.minX + column * step - x, terrain.minZ + row * step - z) };
  };
  for (let row = 0, at = 0; row < rows; row++) for (let column = 0; column < cols; column++, at++) {
    const x = minX + column * step, z = minZ + row * step, own = nearest(a, x, z), other = nearest(b, x, z);
    heights[at] = other.away < own.away ? other.height : own.height;
  }
  return { minX, minZ, step, cols, rows, heights, plates: [...a.plates, ...b.plates] };
}

/**
 * Two areas as one city, for everything that asks about the whole map: search, heat, routes, taps.
 * What `a` holds keeps its numbers, and `b` follows. Roads that meet at the border share their junction there.
 */
export function joinCity(a: City, b: City): City {
  const keyOf = ({ x, z }: { x: number; z: number }): string => `${Math.round(x * 10)}/${Math.round(z * 10)}`;
  const known = new Map(a.roadNodes.map((node) => [keyOf(node), node.id])), roadNodes = [...a.roadNodes];
  const nodeOf = b.roadNodes.map((node) => {
    const same = known.get(keyOf(node));
    if (same !== undefined) return same;
    roadNodes.push({ ...node, id: roadNodes.length });
    return roadNodes.length - 1;
  });
  const road = (index: number): number => index + a.roads.length;
  const { street: s } = a, { street: t } = b, lights = s.stopLines.length, crossings = s.crossings.length;
  const street: StreetDetails = {
    surfaces: {
      asphalt: [...s.surfaces.asphalt, ...t.surfaces.asphalt], sidewalk: [...s.surfaces.sidewalk, ...t.surfaces.sidewalk],
      stone: [...s.surfaces.stone, ...t.surfaces.stone], path: [...s.surfaces.path, ...t.surfaces.path],
    },
    kerbs: [...s.kerbs, ...t.kerbs], strokes: [...s.strokes, ...t.strokes], arrows: [...s.arrows, ...t.arrows],
    stopLines: [...s.stopLines, ...t.stopLines.map((line) => ({ ...line, road: road(line.road), node: nodeOf[line.node] }))],
    yields: [...s.yields, ...t.yields.map((item) => ({ ...item, road: road(item.road), crossing: item.crossing + crossings }))],
    crossings: [...s.crossings, ...t.crossings.map((item) => ({ ...item, stopLine: item.stopLine === null ? null : item.stopLine + lights }))],
    signs: [...s.signs, ...t.signs], bays: [...s.bays, ...t.bays], signals: [...s.signals, ...t.signals.map((node) => nodeOf[node])], walls: [...s.walls, ...t.walls],
    rails: [...s.rails, ...t.rails], railStops: [...s.railStops, ...t.railStops], platforms: [...s.platforms, ...t.platforms], stops: [...s.stops, ...t.stops],
    benches: [...s.benches, ...t.benches], bins: [...s.bins, ...t.bins], recycling: [...s.recycling, ...t.recycling], taps: [...s.taps, ...t.taps], bollards: [...s.bollards, ...t.bollards],
    lamps: [...s.lamps, ...t.lamps], parked: [...s.parked, ...t.parked], streetTrees: concat(s.streetTrees, t.streetTrees),
  };
  return {
    terrain: joinTerrain(a.terrain, b.terrain), buildings: [...a.buildings, ...b.buildings], lines: [...a.lines, ...b.lines], areas: [...a.areas, ...b.areas], roadNodes,
    roads: [...a.roads, ...b.roads.map((piece) => ({ ...piece, from: nodeOf[piece.from], to: nodeOf[piece.to] }))],
    trees: concat(a.trees, b.trees), street, treeMeshes: a.treeMeshes,
  };
}
