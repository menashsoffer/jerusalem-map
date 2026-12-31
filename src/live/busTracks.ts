import type { RoadPiece } from "../data/cityData";
import { poseAt } from "../scene/markings";
import type { RoadNet } from "./busRoads";
import { toPlane } from "./geo";
import type { Fix } from "./liveTypes";
import { createRoadMatcher, type Option, type Route, type Spot } from "./roadMatch";

export interface ShownBus {
  bus: string;
  lineRef: number;
  x: number; z: number; turn: number;
  /** The newest report of where this bus is. The map shows an earlier moment, so it can lie ahead of what is shown. */
  lastFix: number;
  /** The last report before the moment that is shown. */
  passedFix: number;
}

export interface BusTracks {
  /** Takes the positions of an answer in any order. Those older than the last one of the same bus are left out. They are worked in a few at a time by `step`. */
  add(fixes: readonly Fix[]): void;
  clear(): void;
  /** Moves every bus to where it was at `time`. `seconds`: since the last picture, 0 for a jump. */
  step(time: number, seconds: number): void;
  readonly shown: readonly ShownBus[];
  /** Positions still wait to be worked in. */
  isBusy(): boolean;
}

/** The path of one bus with no gap in it. */
interface Chain { times: number[]; /** The line that each report named. A bus can change its line at a terminus. */ lines: number[]; layers: (readonly Option[])[]; trace: Trace | null }
interface Trace {
  times: readonly number[];
  /** Metres driven at each of the times, and how fast it goes there. */
  dist: readonly number[]; speed: readonly number[];
  /** The path: metres along it, x, z, metres to the right of the middle of the road, and the sum of those along the path so far. */
  path: readonly (readonly [number, number, number, number, number])[];
}
interface Bus {
  key: string; waiting: Fix[]; chains: Chain[]; shown: ShownBus | null;
  /** The path that it is on, and the metres that it has driven there. This only grows, so a bus never drives back. */
  path: Trace["path"] | null; at: number;
  slipX: number; slipZ: number; turn: number;
}

/** Without a new position a bus stays where it is for this long, and then it is not shown. */
const HOLD_MS = 180_000;
const GAP_MS = 240_000;
const FASTEST = 25;
const FIXES_MAX = 14;
/** Half of the length over which a turn is rounded, as in life/traffic.ts. */
const CORNER_M = 6;
const BUS_GAP_M = 13;
/** A bus that is held up by more than this passes the one in front. */
const BEHIND_MAX_M = 60;
/** A new report can show that a bus was farther along than it is drawn. It catches up this fast, in m/s, the faster the farther behind it is. */
const CATCH_UP_MAX = 20;
const CATCH_UP = 0.8;
/** A new report can move a bus to the street beside. Up to this far it glides there. */
const SLIP_MAX_M = 40;
/** A bus changes to the lane of the next street over this many metres before and after the corner. */
const BLEND_M = 8;
const WORK_MS = 4;
const FIRST_WORK_MS = 12;

/** Metres to the right of the middle of the road at which a bus drives. The right lane, as painted by tools/road_paint.py. */
export function busSide({ oneWay, width, roadClass }: RoadPiece, isReversed: boolean): number {
  const isParkedOn = roadClass === "residential" || roadClass === "unclassified";
  if (oneWay && isParkedOn) return isReversed ? 0.9 : -0.9;
  if (oneWay) {
    const lanes = Math.max(1, Math.floor((width + 0.2) / 3));
    return (width / 2 - width / lanes / 2);
  }
  return width >= 13 ? width * 0.375 : isParkedOn ? 1.05 : width / 4;
}

/** Speeds that keep a curve through the points from ever going back (Fritsch and Carlson, 1980). */
export function smoothSpeeds(times: readonly number[], dist: readonly number[]): number[] {
  const pace = times.slice(1).map((time, i) => (dist[i + 1] - dist[i]) / (time - times[i]));
  return times.map((_, i) => {
    if (pace.length === 0) return 0;
    if (i === 0 || i === pace.length) return pace[Math.min(i, pace.length - 1)];
    const before = pace[i - 1], after = pace[i];
    return before <= 0 || after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
}

/** Metres driven at `time`, which is held between the first and the last known time. */
export function distanceAt({ times, dist, speed }: Pick<Trace, "times" | "dist" | "speed">, time: number): number {
  const last = times.length - 1;
  if (time <= times[0]) return dist[0];
  if (time >= times[last]) return dist[last];
  let i = 0;
  while (times[i + 1] < time) i++;
  const span = times[i + 1] - times[i], t = (time - times[i]) / span, t2 = t * t, t3 = t2 * t;
  return dist[i] * (2 * t3 - 3 * t2 + 1) + dist[i + 1] * (3 * t2 - 2 * t3) + span * (speed[i] * (t3 - 2 * t2 + t) + speed[i + 1] * (t3 - t2));
}

/** A guess, not a report: a bus that had time for it between two reports stood at the stops in between. Nobody reports stops. */
const STOP_MS = 12_000;
/** No stop is guessed where the bus would have to drive faster than this to make up for it, in m/s. */
const BETWEEN_STOPS_MAX = 9;
/** Not right beside a report, where the bus would have to leap. */
const STOP_CLEAR_M = 15;
/** A stop lies this far to the right of the bus that serves it. */
const STOP_NEAR_M = 1.4, STOP_SIDE_M = 7.5;

/** Adds halts at `stops`, metres along the path, between the reports. Every report keeps its time and its place. */
export function withStops(times: readonly number[], dist: readonly number[], stops: readonly number[]): { times: number[]; dist: number[] } {
  const into = { times: [times[0]], dist: [dist[0]] };
  for (let i = 1; i < times.length; i++) {
    const span = times[i] - times[i - 1], length = dist[i] - dist[i - 1], between = stops.filter((at) => at > dist[i - 1] + STOP_CLEAR_M && at < dist[i] - STOP_CLEAR_M);
    const count = Math.min(between.length, Math.floor((span - (length / BETWEEN_STOPS_MAX) * 1000) / STOP_MS));
    let stood = 0;
    for (const at of between.slice(0, Math.max(0, count))) {
      const arrives = times[i - 1] + stood + ((at - dist[i - 1]) / length) * (span - count * STOP_MS);
      into.times.push(arrives, arrives + STOP_MS);
      into.dist.push(at, at);
      stood += STOP_MS;
    }
    into.times.push(times[i]);
    into.dist.push(dist[i]);
  }
  return into;
}

export function createBusTracks(net: RoadNet, now: () => number = () => performance.now(), stops: readonly { x: number; z: number }[] = []): BusTracks {
  const { roads } = net, matcher = createRoadMatcher(net), buses = new Map<string, Bus>();
  const shown: ShownBus[] = [];
  let hasWorked = false;

  const poseOf = ({ road, isReversed, at }: Spot): { x: number; z: number; dx: number; dz: number } => {
    const pose = poseAt(roads[road].line, isReversed ? matcher.lengths[road] - at : at);
    return isReversed ? { x: pose.x, z: pose.z, dx: -pose.dx, dz: -pose.dz } : pose;
  };
  /** Adds the corners of a route to a path that is `start` metres long. */
  const draw = (path: [number, number, number, number][], { parts }: Route, start: number): void => {
    let along = start;
    for (const { road, isReversed, from, to } of parts) {
      const { line } = roads[road], side = busSide(roads[road], isReversed), length = matcher.lengths[road];
      const corners: number[] = [from];
      let at = 0;
      for (let i = 0; i + 3 < line.length; i += 2) {
        at += Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]);
        const own = isReversed ? length - at : at;
        if (own > from + 0.01 && own < to - 0.01) corners.push(own);
      }
      corners.sort((a, b) => a - b);
      corners.push(to);
      for (const corner of corners) {
        const { x, z } = poseOf({ road, isReversed, at: corner });
        path.push([along + corner - from, x, z, side]);
      }
      along += to - from;
    }
  };
  /** Metres along a path at which the middle of the bus stands when it serves a stop on its right. */
  const stopsAlong = (path: Trace["path"]): number[] => {
    const found: number[] = [];
    for (const { x, z } of stops) {
      let best = -1, least = STOP_SIDE_M;
      for (let i = 0; i + 1 < path.length; i++) {
        const [a, ax, az, side] = path[i], [b, bx, bz] = path[i + 1], length = b - a;
        if (length <= 0) continue;
        const dx = (bx - ax) / length, dz = (bz - az) / length, on = (x - ax) * dx + (z - az) * dz, beside = (z - az) * dx - (x - ax) * dz - side;
        if (on >= 0 && on <= length && beside > STOP_NEAR_M && beside < least) [best, least] = [a + on, beside];
      }
      if (best >= 0) found.push(best);
    }
    return found.sort((a, b) => a - b).filter((at, i, all) => i === 0 || at - all[i - 1] > STOP_CLEAR_M * 2);
  };
  const trace = ({ times, layers }: Chain): Trace => {
    let option: Option | null = layers[layers.length - 1].reduce((best, other) => (other.cost < best.cost ? other : best));
    const options: Option[] = [];
    for (; option; option = option.before) options.unshift(option);
    const dist = [0], path: [number, number, number, number][] = [];
    const first = poseOf(options[0]), last = poseOf(options[options.length - 1]), sideOf = ({ road, isReversed }: Spot): number => busSide(roads[road], isReversed);
    path.push([-CORNER_M * 2, first.x - first.dx * CORNER_M * 2, first.z - first.dz * CORNER_M * 2, sideOf(options[0])], [0, first.x, first.z, sideOf(options[0])]);
    options.slice(1).forEach(({ route }, i) => {
      if (route) draw(path, route, dist[i]);
      dist.push(dist[i] + (route?.length ?? 0));
    });
    const end = dist[dist.length - 1];
    path.push([end + CORNER_M * 2, last.x + last.dx * CORNER_M * 2, last.z + last.dz * CORNER_M * 2, sideOf(options[options.length - 1])]);
    let sum = 0;
    const summed = path.map(([at, x, z, side], i) => {
      if (i > 0) sum += ((at - path[i - 1][0]) * (side + path[i - 1][3])) / 2;
      return [at, x, z, side, sum] as const;
    });
    const course = stops.length > 0 ? withStops(times, dist, stopsAlong(summed)) : { times, dist };
    return { ...course, speed: smoothSpeeds(course.times, course.dist), path: summed };
  };
  /** x, z, and the sum of the metres to the right up to here. */
  const pointOn = (path: Trace["path"], at: number): [number, number, number] => {
    let low = 0, high = path.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (path[middle][0] <= at) low = middle; else high = middle;
    }
    const [a, ax, az, aSide, sum] = path[low], [b, bx, bz, bSide] = path[high], share = b > a ? Math.min(1, Math.max(0, (at - a) / (b - a))) : 0, on = share * (b - a);
    return [ax + (bx - ax) * share, az + (bz - az) * share, sum + on * (aSide + ((bSide - aSide) * share) / 2)];
  };
  const poseAlong = (path: Trace["path"], at: number): { x: number; z: number; turn: number } => {
    const [ax, az] = pointOn(path, at - CORNER_M), [bx, bz] = pointOn(path, at + CORNER_M), length = Math.hypot(bx - ax, bz - az) || 1;
    const dx = (bx - ax) / length, dz = (bz - az) / length, side = (pointOn(path, at + BLEND_M)[2] - pointOn(path, at - BLEND_M)[2]) / (BLEND_M * 2);
    return { x: (ax + bx) / 2 - dz * side, z: (az + bz) / 2 + dx * side, turn: Math.atan2(dz, dx) };
  };

  const take = (bus: Bus, fix: Fix): void => {
    const { x, z } = toPlane(fix.lon, fix.lat), chain = bus.chains[bus.chains.length - 1];
    const before = chain?.times[chain.times.length - 1] ?? -Infinity;
    if (fix.time <= before) return;
    const isLate = fix.time - before > GAP_MS, { options, isBroken } = matcher.next(isLate ? [] : chain?.layers[chain.layers.length - 1] ?? [], x, z);
    if (options.length === 0) return;
    const best = options.reduce((a, b) => (b.cost < a.cost ? b : a));
    const isTooFast = (best.route?.length ?? 0) / ((fix.time - before) / 1000) > FASTEST;
    if (!chain || isLate || isBroken || isTooFast) {
      bus.chains.push({ times: [fix.time], lines: [fix.lineRef], layers: [isTooFast && !isLate && !isBroken ? matcher.next([], x, z).options : options], trace: null });
      if (bus.chains.length > 3) bus.chains.shift();
      return;
    }
    chain.times.push(fix.time);
    chain.lines.push(fix.lineRef);
    chain.layers.push(options);
    chain.trace = null;
    if (chain.times.length > FIXES_MAX) {
      chain.times.shift();
      chain.lines.shift();
      chain.layers.shift();
      for (const option of chain.layers[0] as Option[]) option.before = option.route = null;
    }
  };
  const work = (): void => {
    const until = now() + (hasWorked ? WORK_MS : FIRST_WORK_MS);
    let isLeft = false;
    for (const bus of buses.values()) {
      while (bus.waiting.length > 0 && now() < until) take(bus, bus.waiting.shift() as Fix);
      isLeft ||= bus.waiting.length > 0;
    }
    hasWorked = !isLeft;
  };

  /** Where a bus that stands at x, z is on another path. Of two places that are as near, the one closer to `hoped` counts. */
  const refind = (path: Trace["path"], x: number, z: number, hoped: number): number => {
    let best = hoped, least = Infinity;
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, ax, az, aSide] = path[i], [b, bx, bz] = path[i + 1], length = b - a;
      if (length <= 0) continue;
      // The bus is drawn to the right of the middle of the road.
      const dx = (bx - ax) / length, dz = (bz - az) / length, px = x + dz * aSide, pz = z - dx * aSide;
      const along = Math.min(length, Math.max(0, (px - ax) * dx + (pz - az) * dz)), at = a + along;
      const cost = Math.hypot(px - ax - dx * along, pz - az - dz * along) + Math.abs(at - hoped) * 0.05;
      if (cost < least) [best, least] = [at, cost];
    }
    return best;
  };
  /** Metres to the middle of the next bus ahead in the same lane. */
  const roomAhead = (all: readonly { bus: Bus }[], i: number): number => {
    const own = all[i].bus.shown as ShownBus, dx = Math.cos(own.turn), dz = Math.sin(own.turn);
    return Math.min(...all.map(({ bus }, k) => {
      const { x, z, turn } = bus.shown as ShownBus, ahead = (x - own.x) * dx + (z - own.z) * dz, beside = Math.abs((z - own.z) * dx - (x - own.x) * dz);
      const isAhead = k !== i && (ahead > 0.01 || (ahead > -0.01 && k < i));
      return isAhead && beside < 2.4 && dx * Math.cos(turn) + dz * Math.sin(turn) > 0.5 ? ahead : Infinity;
    }));
  };

  const step: BusTracks["step"] = (time, seconds) => {
    work();
    shown.length = 0;
    const moving: { bus: Bus; path: Trace["path"]; goal: number; isNew: boolean; wasX: number; wasZ: number }[] = [];
    for (const [key, bus] of buses) {
      const i = bus.chains.findLastIndex(({ times }) => times[0] <= time), chain = bus.chains[i], newest = bus.chains[bus.chains.length - 1];
      const known = newest?.times[newest.times.length - 1] ?? -Infinity;
      if (bus.waiting.length === 0 && known < time - GAP_MS * 2) { buses.delete(key); continue; }
      if (!chain || time > chain.times[chain.times.length - 1] + HOLD_MS) { bus.shown = bus.path = null; continue; }
      const { path, ...course } = (chain.trace ??= trace(chain)), goal = distanceAt(course, time), old = bus.shown, isNew = !old || seconds === 0;
      if (isNew) {
        bus.at = goal;
        bus.slipX = bus.slipZ = 0;
      } else if (bus.path !== path) {
        const at = refind(path, old.x - bus.slipX, old.z - bus.slipZ, goal), { x, z } = poseAlong(path, at);
        [bus.at, bus.slipX, bus.slipZ] = [at, old.x - x, old.z - z];
        if (Math.hypot(bus.slipX, bus.slipZ) > SLIP_MAX_M) [bus.at, bus.slipX, bus.slipZ] = [goal, 0, 0];
      }
      bus.path = path;
      const wasX = old?.x ?? 0, wasZ = old?.z ?? 0;
      const passed = Math.max(0, chain.times.findLastIndex((other) => other <= time));
      bus.shown = Object.assign(old ?? { bus: key }, { lineRef: chain.lines[passed], ...poseAlong(path, bus.at), lastFix: known, passedFix: chain.times[passed] });
      shown.push(bus.shown);
      moving.push({ bus, path, goal, isNew, wasX, wasZ });
    }
    // Buses stop one behind the other and their positions are a few metres off, so one waits until the one in front has left.
    // After a jump there is no time to wait: there they are put in line at once.
    const room = moving.map((_, i) => roomAhead(moving, i));
    moving.forEach(({ bus, path, goal, isNew }, i) => {
      const left = goal - bus.at, free = left < BEHIND_MAX_M ? Math.max(0, room[i] - BUS_GAP_M) : Infinity;
      if (!isNew && left > 0) bus.at += Math.min(left, free, seconds * Math.min(CATCH_UP_MAX, 2 + left * CATCH_UP));
      Object.assign(bus.shown as ShownBus, poseAlong(path, bus.at));
    });
    if (seconds === 0) for (let round = 0; round < 6; round++) {
      moving.map((_, i) => roomAhead(moving, i)).forEach((gap, i) => {
        const { bus, path, goal } = moving[i];
        if (gap < BUS_GAP_M) bus.at = Math.max(goal - BEHIND_MAX_M, bus.at - (BUS_GAP_M - gap));
        Object.assign(bus.shown as ShownBus, poseAlong(path, bus.at));
      });
    }
    const fade = Math.exp(-seconds / 1.2), swing = 1 - Math.exp(-seconds * 5);
    for (const { bus, isNew, wasX, wasZ } of moving) {
      const own = bus.shown as ShownBus, turned = Math.atan2(Math.sin(own.turn - bus.turn), Math.cos(own.turn - bus.turn));
      // A bus that turns back does so over a moment, not at once.
      own.turn = bus.turn = isNew ? own.turn : bus.turn + turned * swing;
      bus.slipX *= fade;
      bus.slipZ *= fade;
      // Whatever else moves a bus faster than a bus can drive, such as turning back on the spot, becomes a glide too.
      const aside = Math.hypot(own.x + bus.slipX - wasX, own.z + bus.slipZ - wasZ);
      if (!isNew && aside > FASTEST * 1.2 * seconds && aside < SLIP_MAX_M) [bus.slipX, bus.slipZ] = [wasX - own.x, wasZ - own.z];
      own.x += bus.slipX;
      own.z += bus.slipZ;
    }
  };

  return {
    shown, step,
    isBusy: () => [...buses.values()].some(({ waiting }) => waiting.length > 0),
    clear: () => { buses.clear(); shown.length = 0; hasWorked = false; },
    add: (fixes) => {
      for (const fix of [...fixes].sort((a, b) => a.time - b.time)) {
        const bus = buses.get(fix.bus) ?? { key: fix.bus, waiting: [], chains: [], shown: null, path: null, at: 0, slipX: 0, slipZ: 0, turn: 0 };
        buses.set(fix.bus, bus);
        bus.waiting.push(fix);
      }
    },
  };
}
