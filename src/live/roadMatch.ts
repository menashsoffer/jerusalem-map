import type { RoadPiece } from "../data/cityData";
import type { RoadNet } from "./busRoads";

/** A place on a road, and the way the bus drives there. `at`: metres from where it enters. */
export interface Spot { road: number; isReversed: boolean; at: number }
export interface Route { /** Metres on the ground. */ length: number; /** The roads in order, with the part of each that is driven. */ parts: readonly { road: number; isReversed: boolean; from: number; to: number }[] }
/** A possible place of one fix, with the cheapest way that leads to it. */
export interface Option extends Spot { cost: number; before: Option | null; route: Route | null }

/** Positions this far from any road are left out. */
const NEAR_M = 35;
const ROADS_MAX = 4;
/** Typical error of a position. */
const ERROR_M = 9;
/** A way that is this much longer than the straight line is as unlikely as a position one ERROR_M off. */
const DETOUR_M = 45;
/** The roads know no bus lanes against the one-way direction, so that is allowed at a price. */
const AGAINST = 1.8;
const U_TURN_M = 90;
/** A bus that seems to go back by less than this stands still. */
const JITTER_M = 30;
const CELL_M = 60;

export interface RoadMatcher {
  readonly lengths: readonly number[];
  /** The possible places of the next position, given those of the last one. Empty when no road is near. */
  next(before: readonly Option[], x: number, z: number): { options: Option[]; /** No road leads here from the last place, so a new track starts. */ isBroken: boolean };
}

const lengthOf = (line: Float32Array): number => {
  let sum = 0;
  for (let i = 0; i + 3 < line.length; i += 2) sum += Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]);
  return sum;
};

function nearestOn({ line }: RoadPiece, x: number, z: number): { away: number; at: number } {
  let away = Infinity, at = 0, before = 0;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const dx = line[i + 2] - line[i], dz = line[i + 3] - line[i + 1], length = Math.hypot(dx, dz);
    const share = Math.min(1, Math.max(0, ((x - line[i]) * dx + (z - line[i + 1]) * dz) / (length * length || 1)));
    const distance = Math.hypot(x - line[i] - dx * share, z - line[i + 1] - dz * share);
    if (distance < away) [away, at] = [distance, before + share * length];
    before += length;
  }
  return { away, at };
}

interface Step { node: number; cost: number; road: number; isReversed: boolean; back: number }

/** Finds the streets that a bus drove between its reported positions: the likeliest chain of places, by distance and detour (a hidden Markov model). */
export function createRoadMatcher(net: RoadNet): RoadMatcher {
  const { roads } = net, lengths = roads.map(({ line }) => lengthOf(line));
  const leaving: { road: number; isReversed: boolean }[][] = net.roadNodes.map(() => []);
  const cells = new Map<string, Set<number>>();
  roads.forEach((road, i) => {
    leaving[road.from].push({ road: i, isReversed: false });
    leaving[road.to].push({ road: i, isReversed: true });
    for (let k = 0; k + 3 < road.line.length; k += 2) {
      const [ax, az, bx, bz] = road.line.subarray(k, k + 4), steps = Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL_M / 2)) || 1;
      for (let s = 0; s <= steps; s++) {
        const key = `${Math.floor((ax + ((bx - ax) * s) / steps) / CELL_M)}/${Math.floor((az + ((bz - az) * s) / steps) / CELL_M)}`;
        const cell = cells.get(key);
        if (cell) cell.add(i); else cells.set(key, new Set([i]));
      }
    }
  });
  const endOf = ({ road, isReversed }: Pick<Spot, "road" | "isReversed">): number => (isReversed ? roads[road].from : roads[road].to);
  const priceOf = (road: number, isReversed: boolean): number => (isReversed && roads[road].oneWay ? AGAINST : 1);

  const near = (x: number, z: number): (Spot & { away: number })[] => {
    const found = new Set<number>(), cx = Math.floor(x / CELL_M), cz = Math.floor(z / CELL_M);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) cells.get(`${cx + i}/${cz + j}`)?.forEach((road) => found.add(road));
    return [...found].map((road) => ({ road, ...nearestOn(roads[road], x, z) })).filter(({ away }) => away <= NEAR_M)
      .sort((a, b) => a.away - b.away).slice(0, ROADS_MAX)
      .flatMap(({ road, at, away }) => [{ road, at, away, isReversed: false }, { road, at: lengths[road] - at, away, isReversed: true }]);
  };

  /** All places that can be reached from the end of a road within `limit`, cheapest first (Dijkstra). */
  const search = (start: Spot, limit: number): Map<number, Step> => {
    const settled = new Map<number, Step>(), heap: Step[] = [];
    const push = (step: Step): void => {
      let i = heap.push(step) - 1;
      for (let up = (i - 1) >> 1; i > 0 && heap[up].cost > step.cost; up = (i - 1) >> 1) { heap[i] = heap[up]; i = up; }
      heap[i] = step;
    };
    const pop = (): Step => {
      const top = heap[0], last = heap.pop() as Step;
      if (heap.length === 0) return top;
      let i = 0;
      for (let down = 1; down < heap.length; down = i * 2 + 1) {
        if (down + 1 < heap.length && heap[down + 1].cost < heap[down].cost) down++;
        if (heap[down].cost >= last.cost) break;
        heap[i] = heap[down];
        i = down;
      }
      heap[i] = last;
      return top;
    };
    push({ node: endOf(start), cost: 0, road: start.road, isReversed: start.isReversed, back: -1 });
    while (heap.length > 0) {
      const step = pop();
      if (settled.has(step.node)) continue;
      settled.set(step.node, step);
      for (const { road, isReversed } of leaving[step.node]) {
        const cost = step.cost + lengths[road] * priceOf(road, isReversed) + (road === step.road ? U_TURN_M : 0), node = endOf({ road, isReversed });
        if (cost <= limit && !settled.has(node)) push({ node, cost, road, isReversed, back: step.node });
      }
    }
    return settled;
  };

  const routeTo = (from: Spot, to: Spot, reached: Map<number, Step>): { cost: number; route: Route } | null => {
    if (from.road === to.road && from.isReversed === to.isReversed && to.at >= from.at) {
      const length = to.at - from.at;
      return { cost: length * priceOf(to.road, to.isReversed), route: { length, parts: [{ road: from.road, isReversed: from.isReversed, from: from.at, to: to.at }] } };
    }
    const entry = to.isReversed ? roads[to.road].to : roads[to.road].from, last = reached.get(entry);
    if (!last) return null;
    const parts = [{ road: to.road, isReversed: to.isReversed, from: 0, to: to.at }];
    for (let step = last; step.back !== -1; step = reached.get(step.back) as Step) parts.unshift({ road: step.road, isReversed: step.isReversed, from: 0, to: lengths[step.road] });
    parts.unshift({ road: from.road, isReversed: from.isReversed, from: from.at, to: lengths[from.road] });
    const cost = (lengths[from.road] - from.at) * priceOf(from.road, from.isReversed) + last.cost + to.at * priceOf(to.road, to.isReversed) + (last.road === to.road ? U_TURN_M : 0);
    return { cost, route: { length: parts.reduce((sum, part) => sum + part.to - part.from, 0), parts } };
  };
  const placeOf = ({ road, isReversed, at }: Spot): [number, number] => {
    const { line } = roads[road];
    let left = isReversed ? lengths[road] - at : at;
    for (let i = 0; i + 3 < line.length; i += 2) {
      const length = Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]);
      if (left <= length || i + 5 >= line.length) return [line[i] + (line[i + 2] - line[i]) * Math.min(1, left / (length || 1)), line[i + 1] + (line[i + 3] - line[i + 1]) * Math.min(1, left / (length || 1))];
      left -= length;
    }
    return [line[0], line[1]];
  };

  return {
    lengths,
    next: (before, x, z) => {
      const spots = near(x, z), ownCost = ({ away, road, isReversed }: (typeof spots)[number]): number => (away / ERROR_M) ** 2 / 2 + (priceOf(road, isReversed) > 1 ? 1.5 : 0);
      const fresh = (): Option[] => spots.map(({ away, ...spot }) => ({ ...spot, cost: ownCost({ away, ...spot }), before: null, route: null }));
      if (before.length === 0 || spots.length === 0) return { options: fresh(), isBroken: before.length > 0 };
      // Chains that are far less likely than the best one are not worth a search.
      const best = Math.min(...before.map(({ cost }) => cost)), alive = before.filter(({ cost }) => cost < best + 9);
      const options = new Map<(typeof spots)[number], Option>();
      for (const from of alive) {
        const [fx, fz] = placeOf(from), straight = Math.hypot(x - fx, z - fz), reached = search(from, straight * 1.8 + 350);
        for (const spot of spots) {
          const { away, ...to } = spot;
          const isStanding = from.road === to.road && from.isReversed === to.isReversed && to.at < from.at && from.at - to.at < JITTER_M;
          const way = isStanding ? { cost: 0, route: { length: 0, parts: [{ road: from.road, isReversed: from.isReversed, from: from.at, to: from.at }] } } : routeTo(from, to, reached);
          if (!way) continue;
          const detour = isStanding ? (from.at - to.at) / 2 : Math.max(0, way.cost - straight);
          const cost = from.cost + ownCost(spot) + detour / DETOUR_M, known = options.get(spot);
          if (!known || cost < known.cost) options.set(spot, { ...to, at: isStanding ? from.at : to.at, cost, before: from, route: way.route });
        }
      }
      return options.size > 0 ? { options: [...options.values()], isBroken: false } : { options: fresh(), isBroken: true };
    },
  };
}
