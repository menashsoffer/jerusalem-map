export interface RoadNode { id: number; x: number; z: number }
export interface RoadEdge { from: number; to: number; lengthM: number; speedKmh: number; oneWay: boolean }
export interface RoadGraph { nodes: readonly RoadNode[]; edges: readonly RoadEdge[] }
export interface Stop { id: string; x: number; z: number; visitMinutes: number }

export interface SurveyRoute {
  orderedStopIds: readonly string[];
  /** Node ids along the whole drive, for drawing the line. */
  pathNodeIds: readonly number[];
  driveMinutes: number;
  visitMinutes: number;
  /** Stops with no road within reach, or not reachable. Never dropped silently. */
  unreachableStopIds: readonly string[];
}

interface Link { to: number; minutes: number }
interface Tree { minutes: Float64Array; previous: Int32Array }

const MAX_WALK_M = 120;
/** Up to here the best order is found for certain; above it, a very good one. */
const EXACT_STOPS = 12;

/** Smallest-first queue of nodes by travel time. */
class Queue {
  private readonly items: [minutes: number, node: number][] = [];

  push(minutes: number, node: number): void {
    const { items } = this;
    let at = items.push([minutes, node]) - 1;
    while (at > 0) {
      const parent = (at - 1) >> 1;
      if (items[parent][0] <= items[at][0]) break;
      [items[parent], items[at]] = [items[at], items[parent]];
      at = parent;
    }
  }

  pop(): [number, number] | undefined {
    const { items } = this;
    const first = items[0], last = items.pop();
    if (!last || items.length === 0) return first;
    items[0] = last;
    for (let at = 0; ;) {
      let smallest = at;
      for (const child of [at * 2 + 1, at * 2 + 2]) {
        if (child < items.length && items[child][0] < items[smallest][0]) smallest = child;
      }
      if (smallest === at) return first;
      [items[smallest], items[at]] = [items[at], items[smallest]];
      at = smallest;
    }
  }
}

function shortestFrom(start: number, links: readonly (readonly Link[])[]): Tree {
  const minutes = new Float64Array(links.length).fill(Infinity);
  const previous = new Int32Array(links.length).fill(-1);
  const queue = new Queue();
  minutes[start] = 0;
  queue.push(0, start);
  for (let next = queue.pop(); next; next = queue.pop()) {
    const [reached, node] = next;
    if (reached > minutes[node]) continue;
    for (const link of links[node]) {
      const total = reached + link.minutes;
      if (total < minutes[link.to]) {
        minutes[link.to] = total;
        previous[link.to] = node;
        queue.push(total, link.to);
      }
    }
  }
  return { minutes, previous };
}

function nearestNode(nodes: readonly RoadNode[], usable: ReadonlySet<number>, x: number, z: number): { index: number; distance: number } {
  let index = -1, distance = Infinity;
  nodes.forEach((node, at) => {
    const away = Math.hypot(node.x - x, node.z - z);
    if (away < distance && usable.has(at)) [index, distance] = [at, away];
  });
  return { index, distance };
}

/** Tries every order at once by remembering the best way to have visited each group of stops. */
function bestOrder(count: number, cost: (from: number, to: number) => number): number[] {
  const groups = 1 << count;
  const minutes = new Float64Array(groups * count).fill(Infinity);
  const before = new Int8Array(groups * count).fill(-1);
  for (let stop = 0; stop < count; stop++) minutes[(1 << stop) * count + stop] = cost(0, stop + 1);
  for (let group = 1; group < groups; group++) {
    for (let last = 0; last < count; last++) {
      const soFar = minutes[group * count + last];
      if (soFar === Infinity) continue;
      for (let next = 0; next < count; next++) {
        if (group & (1 << next)) continue;
        const at = (group | (1 << next)) * count + next, total = soFar + cost(last + 1, next + 1);
        if (total < minutes[at]) [minutes[at], before[at]] = [total, last];
      }
    }
  }
  const order: number[] = [];
  let group = groups - 1, last = 0;
  for (let stop = 1; stop < count; stop++) if (minutes[group * count + stop] < minutes[group * count + last]) last = stop;
  while (last !== -1 && group > 0) {
    order.unshift(last + 1);
    const previous = before[group * count + last];
    group &= ~(1 << last);
    last = previous;
  }
  return [0, ...order];
}

/** Nearest neighbour first, then moving and reversing stretches while that shortens the drive. Costs are per direction. */
function orderStops(count: number, cost: (from: number, to: number) => number): number[] {
  const left = Array.from({ length: count }, (_, i) => i + 1);
  let order = [0];
  while (left.length > 0) {
    const here = order[order.length - 1];
    let best = 0;
    left.forEach((stop, at) => { if (cost(here, stop) < cost(here, left[best])) best = at; });
    order.push(...left.splice(best, 1));
  }
  const total = (path: readonly number[]): number => path.reduce((sum, stop, i) => (i ? sum + cost(path[i - 1], stop) : 0), 0);
  let current = total(order);
  for (let improved = true; improved;) {
    improved = false;
    for (let i = 1; i < order.length; i++) {
      for (let j = i; j < order.length; j++) {
        const stretch = order.slice(i, j + 1), rest = [...order.slice(0, i), ...order.slice(j + 1)];
        for (let at = 1; at <= rest.length; at++) {
          for (const piece of [stretch, stretch.toReversed()]) {
            const candidate = [...rest.slice(0, at), ...piece, ...rest.slice(at)];
            const length = total(candidate);
            if (length < current - 1e-9) [order, current, improved] = [candidate, length, true];
          }
        }
        if (improved) break;
      }
      if (improved) break;
    }
  }
  return order;
}

export function planSurveyRoute(graph: RoadGraph, start: { x: number; z: number }, stops: readonly Stop[]): SurveyRoute {
  const indexOf = new Map(graph.nodes.map((node, index) => [node.id, index]));
  const links: Link[][] = graph.nodes.map(() => []);
  const onRoad = new Set<number>();
  for (const edge of graph.edges) {
    const from = indexOf.get(edge.from), to = indexOf.get(edge.to);
    if (from === undefined || to === undefined) continue;
    const minutes = (edge.lengthM / 1000 / edge.speedKmh) * 60;
    links[from].push({ to, minutes });
    if (!edge.oneWay) links[to].push({ to: from, minutes });
    onRoad.add(from).add(to);
  }
  const origin = nearestNode(graph.nodes, onRoad, start.x, start.z).index;
  const fromStart = origin >= 0 ? shortestFrom(origin, links) : null;
  // Only nodes that can be driven to, so that a cut-off lane next to a building does not hide the street behind it.
  const drivable = new Set([...onRoad].filter((node) => fromStart && fromStart.minutes[node] < Infinity));
  const reachable: { stop: Stop; node: number }[] = [], unreachableStopIds: string[] = [];
  for (const stop of stops) {
    const { index, distance } = nearestNode(graph.nodes, drivable, stop.x, stop.z);
    if (distance <= MAX_WALK_M) reachable.push({ stop, node: index });
    else unreachableStopIds.push(stop.id);
  }
  const places = [origin, ...reachable.map((item) => item.node)];
  const trees = fromStart ? [fromStart, ...reachable.map((item) => shortestFrom(item.node, links))] : [];
  // A dead end with no way out is allowed last, so it costs a lot instead of being impossible.
  const cost = (from: number, to: number): number => Math.min(trees[from].minutes[places[to]], 1e6);
  const order = reachable.length <= EXACT_STOPS ? bestOrder(reachable.length, cost) : orderStops(reachable.length, cost);

  const path: number[] = [];
  let driveMinutes = 0;
  const visited: Stop[] = [];
  let here = 0;
  for (const next of order.slice(1)) {
    const { minutes, previous } = trees[here];
    const { stop } = reachable[next - 1];
    if (minutes[places[next]] === Infinity) {
      unreachableStopIds.push(stop.id);
      continue;
    }
    const leg: number[] = [];
    for (let node = places[next]; node !== -1; node = previous[node]) leg.push(node);
    path.push(...leg.reverse().slice(path.length > 0 ? 1 : 0));
    driveMinutes += minutes[places[next]];
    visited.push(stop);
    here = next;
  }
  return {
    orderedStopIds: visited.map((stop) => stop.id), pathNodeIds: path.map((index) => graph.nodes[index].id), driveMinutes,
    visitMinutes: visited.reduce((sum, stop) => sum + stop.visitMinutes, 0), unreachableStopIds,
  };
}
