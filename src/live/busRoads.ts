import type { City, RoadPiece } from "../data/cityData";
import { distanceToLine } from "../data/geometry";

/** Junctions this close to a street are on it. The two files round their lines differently. */
const ON_LINE_M = 0.9;
const SAME_NODE_M = 1.2;
const CELL_M = 40;
/** A street with a private road along most of it is not a new one, even if the two are cut at other junctions. */
const SAME_ROAD_M = 1.5;
const SAME_SHARE = 0.8;
const SAMPLE_M = 8;
const BUS_KMH = 40;

export type RoadNet = Pick<City, "roads" | "roadNodes">;

/**
 * The roads of the map are those that a private car may use. Streets that only buses may enter are drawn but are not among them,
 * so this adds them: every drawn street between two junctions that no road joins or follows yet. Their direction is not known, so buses may use both.
 */
export function withBusStreets(city: Pick<City, "roads" | "roadNodes" | "lines">): RoadNet {
  const roads: RoadPiece[] = [...city.roads], roadNodes = [...city.roadNodes], cells = new Map<string, number[]>();
  const keyOf = (x: number, z: number): string => `${Math.floor(x / CELL_M)}/${Math.floor(z / CELL_M)}`;
  const file = (node: { id: number; x: number; z: number }): void => { cells.set(keyOf(node.x, node.z), [...(cells.get(keyOf(node.x, node.z)) ?? []), node.id]); };
  roadNodes.forEach(file);
  const nodesNear = (x: number, z: number): number[] => [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => cells.get(keyOf(x + i * CELL_M, z + j * CELL_M)) ?? []));
  const nodeAt = (x: number, z: number): number => {
    const known = nodesNear(x, z).find((id) => Math.hypot(roadNodes[id].x - x, roadNodes[id].z - z) < SAME_NODE_M);
    if (known !== undefined) return known;
    const id = roadNodes.length;
    roadNodes.push({ id, x, z });
    file(roadNodes[id]);
    return id;
  };
  const streets = city.lines.filter(({ kind }) => kind === "drive");
  // First the ends of all streets, so that streets for buses only also meet each other.
  for (const { line } of streets) for (const i of [0, line.length - 2]) nodeAt(line[i], line[i + 1]);
  const joined = new Set(roads.flatMap(({ from, to }) => [`${from}/${to}`, `${to}/${from}`]));

  const roadsIn = new Map<string, Set<number>>();
  city.roads.forEach(({ line }, i) => {
    for (let k = 0; k + 3 < line.length; k += 2) for (let s = 0, steps = Math.ceil(Math.hypot(line[k + 2] - line[k], line[k + 3] - line[k + 1]) / SAMPLE_M) || 1; s <= steps; s++) {
      const key = keyOf(line[k] + ((line[k + 2] - line[k]) * s) / steps, line[k + 1] + ((line[k + 3] - line[k + 1]) * s) / steps), own = roadsIn.get(key);
      if (own) own.add(i); else roadsIn.set(key, new Set([i]));
    }
  });
  const isKnown = (line: Float32Array): boolean => {
    let known = 0, all = 0;
    for (let k = 0; k + 3 < line.length; k += 2) for (let s = 0, steps = Math.ceil(Math.hypot(line[k + 2] - line[k], line[k + 3] - line[k + 1]) / SAMPLE_M) || 1; s < steps; s++) {
      const share = (s + 0.5) / steps, x = line[k] + (line[k + 2] - line[k]) * share, z = line[k + 1] + (line[k + 3] - line[k + 1]) * share;
      all += 1;
      known += Number([-2, 2].some((dx) => [-2, 2].some((dz) => [...(roadsIn.get(keyOf(x + dx, z + dz)) ?? [])].some((i) => distanceToLine(city.roads[i].line, x, z) < SAME_ROAD_M))));
    }
    return known / all > SAME_SHARE;
  };

  for (const { line, width } of streets) {
    const stops = new Map<number, { along: number; away: number }>(), starts: number[] = [];
    let before = 0;
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax, az, bx, bz] = line.subarray(i, i + 4), length = Math.hypot(bx - ax, bz - az);
      starts.push(before);
      for (let s = 0; s <= Math.ceil(length / CELL_M); s++) {
        const share = Math.min(1, (s * CELL_M) / (length || 1));
        for (const id of nodesNear(ax + (bx - ax) * share, az + (bz - az) * share)) {
          const { x, z } = roadNodes[id], on = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (length * length || 1)));
          const away = Math.hypot(x - ax - (bx - ax) * on, z - az - (bz - az) * on), known = stops.get(id);
          if (away < ON_LINE_M && (!known || away < known.away)) stops.set(id, { along: before + on * length, away });
        }
      }
      before += length;
    }
    const order = [...stops].sort((a, b) => a[1].along - b[1].along);
    for (let k = 0; k + 1 < order.length; k++) {
      const [[from, { along: start }], [to, { along: end }]] = [order[k], order[k + 1]];
      if (end - start < 0.5 || joined.has(`${from}/${to}`)) continue;
      const middle = starts.flatMap((at, i) => (at > start + 0.1 && at < end - 0.1 ? [line[i * 2], line[i * 2 + 1]] : []));
      const piece = Float32Array.from([roadNodes[from].x, roadNodes[from].z, ...middle, roadNodes[to].x, roadNodes[to].z]);
      if (!isKnown(piece)) roads.push({ from, to, lengthM: end - start, speedKmh: BUS_KMH, oneWay: false, width, roadClass: "bus", line: piece });
    }
  }
  return { roads, roadNodes };
}
