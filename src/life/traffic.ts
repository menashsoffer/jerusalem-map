import type { City, RoadPiece } from "../data/cityData";
import { busHalts, type BusHalt } from "./busHalts";
import type { StopLine } from "../data/streetData";
import { randomFrom } from "../data/random";
import { poseAt, type Pose } from "../scene/markings";
import { NO_GUESTS, type Guests } from "./guests";
import { COLOURS, kindsOf, LENGTHS, MOVING, pickByShare, type VehicleKind } from "../scene/vehicles";

export interface Vehicle {
  kind: VehicleKind;
  colour: string;
  length: number;
  x: number; z: number; turn: number;
  /** Set for a real bus: which one it is. */
  key?: string;
  /** Seconds that an invented bus still stands at a stop, 0 when it does not. Left out for a real bus, of which nobody knows. */
  dwell?: number;
}

interface Leg { road: number; isReversed: boolean }
interface Driver extends Vehicle {
  dwell: number; /** The stop that it has served last. */ served: number;
  leg: Leg; next: Leg | null; before: Leg | null;
  at: number; speed: number; /** Metres right of the middle: where it is, and where it wants to be. */ side: number; lane: number; waited: number; /** How many cars stand between this one and the light or the people that hold the queue up. Infinity: nothing holds it. */ queue: number; stood: number; overlapped: number; dx: number; dz: number;
}

export type Light = "green" | "amber" | "red";

export interface Traffic {
  vehicles: readonly Vehicle[];
  step(seconds: number, focus: { x: number; z: number }): void;
  isGreen(node: number, dx: number, dz: number): boolean;
  lightAt(node: number, dx: number, dz: number): Light;
  /** Whether people have time to cross in front of this direction. */
  canWalk(node: number, dx: number, dz: number): boolean;
}

const REACH_M = 460;
const MIN_LANE_M = 3;
const isLong = ({ kind }: Vehicle): boolean => kind === "bus" || kind === "truck";
/** Half the length of road over which a turn is rounded. */
const CORNER_M = 4.5;
/** Each way of a junction has its turn for this long. */
const SLOT_S = 13;
/** Stop lines within about 28 degrees of the first one belong to its way. */
const SAME_WAY = 0.88;
const GREEN_S = 9.5;
const AMBER_S = 2.5;
/** People stop setting out this long before the cars get green. */
const CLEAR_S = 7.5;
/** An invented bus stands this long at a stop. */
const BUS_DWELL_S = 15;
/** From here on it keeps to the kerb. */
const PULL_IN_M = 28;
const PATIENCE_S = 5;
/** After this long a car is stuck for good and starts again elsewhere. */
const STUCK_S = 14;
/** A longer line than this is not a queue but a ring of cars that wait for each other. */
const QUEUE_MAX = 14;
/** Nobody stands longer than this, whatever the reason. */
const STAND_S = 80;
/** Cars that end up inside each other are parted this soon. */
const OVERLAP_S = 1.5;
const ONE_JUNCTION_M = 32;
const PULL = 2.2;
const BRAKE = 6;
const BUSY: Record<string, number> = { trunk: 7, primary: 7, secondary: 6, tertiary: 4, residential: 1.2, unclassified: 1, living_street: 0.2, service: 0.02 };

/** `crossed` holds the crossings that people are on now. Cars and buses that drive the real one-way streets and stop at the real traffic lights. Invented traffic, for looks only. It makes way for the `guests`. */
export function createTraffic(city: City, amount: number, crossed: ReadonlySet<number> = new Set(), guests: Guests = NO_GUESTS, halts: readonly BusHalt[] = busHalts(city)): Traffic {
  const random = randomFrom("traffic"), { roads, roadNodes } = city;
  const lengths = roads.map(({ line }) => {
    let sum = 0;
    for (let i = 0; i + 3 < line.length; i += 2) sum += Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]);
    return sum;
  });
  const stopsOn = new Map<number, (StopLine & { dx: number; dz: number })[]>();
  for (const line of city.street.stopLines) {
    const key = line.road * 2 + Number(line.isReversed);
    stopsOn.set(key, [...(stopsOn.get(key) ?? []), { ...line, dx: Math.cos(line.turn), dz: Math.sin(line.turn) }].sort((a, b) => a.at - b.at));
  }
  const haltsOn = new Map<number, BusHalt[]>();
  for (const halt of halts) {
    const key = halt.road * 2 + Number(halt.isReversed);
    haltsOn.set(key, [...(haltsOn.get(key) ?? []), halt]);
  }
  const leaving: Leg[][] = roadNodes.map(() => []);
  roads.forEach((road, i) => {
    leaving[road.from].push({ road: i, isReversed: false });
    if (!road.oneWay) leaving[road.to].push({ road: i, isReversed: true });
  });
  // One real junction is often several nodes: those near each other share one rhythm. Stop lines that point the same way have
  // green together, and each other way gets its own turn, so that no two crossing streets drive at once.
  const rhythm = new Map<number, { ways: { dx: number; dz: number }[]; shift: number }>();
  const clusters: { nodes: number[] }[] = [];
  for (const node of city.street.signals) {
    const { x, z } = roadNodes[node];
    const near = clusters.filter(({ nodes }) => nodes.some((other) => Math.hypot(roadNodes[other].x - x, roadNodes[other].z - z) < ONE_JUNCTION_M));
    const merged = { nodes: [node, ...near.flatMap(({ nodes }) => nodes)] };
    for (const old of near) clusters.splice(clusters.indexOf(old), 1);
    clusters.push(merged);
  }
  for (const { nodes } of clusters) {
    const members = new Set(nodes), ways: { dx: number; dz: number }[] = [];
    for (const { turn } of city.street.stopLines.filter(({ node }) => members.has(node)).sort((a, b) => b.wide - a.wide)) {
      const dx = Math.cos(turn), dz = Math.sin(turn);
      if (!ways.some((way) => Math.abs(way.dx * dx + way.dz * dz) > SAME_WAY)) ways.push({ dx, dz });
    }
    if (ways.length > 0) for (const node of nodes) rhythm.set(node, { ways, shift: Math.min(...nodes) * 7 });
  }
  let clock = 0;

  /** Seconds since the light of this direction turned green, and seconds until it does so again. Null where there is no light. */
  const phaseOf = (node: number, dx: number, dz: number): { since: number; left: number } | null => {
    const own = rhythm.get(node);
    if (!own) return null;
    const match = own.ways.map((way) => Math.abs(way.dx * dx + way.dz * dz)), turn = match.indexOf(Math.max(...match));
    const cycle = SLOT_S * Math.max(2, own.ways.length), since = (clock + own.shift + cycle - turn * SLOT_S) % cycle;
    return { since, left: cycle - since };
  };
  const lightAt = (node: number, dx: number, dz: number): Light => {
    const phase = phaseOf(node, dx, dz);
    if (phase === null) return "green";
    return phase.since < GREEN_S ? "green" : phase.since < GREEN_S + AMBER_S ? "amber" : "red";
  };
  const isGreen = (node: number, dx: number, dz: number): boolean => lightAt(node, dx, dz) === "green";
  const canWalk = (node: number, dx: number, dz: number): boolean => {
    const phase = phaseOf(node, dx, dz);
    return phase === null || (phase.since > GREEN_S + AMBER_S + 0.6 && phase.left > CLEAR_S);
  };
  const endOf = ({ road, isReversed }: Leg): number => (isReversed ? roads[road].from : roads[road].to);
  const poseOn = ({ road, isReversed }: Leg, at: number): Pose => {
    if (!isReversed) return poseAt(roads[road].line, at);
    const pose = poseAt(roads[road].line, lengths[road] - at);
    return { x: pose.x, z: pose.z, dx: -pose.dx, dz: -pose.dz };
  };
  const laneSide = (road: RoadPiece): number => {
    const isParkedOn = ["residential", "unclassified"].includes(road.roadClass);
    if (road.oneWay && isParkedOn) return -0.9;
    if (road.oneWay) {
      // As many lanes as are painted, see tools/road_paint.py.
      const lanes = Math.max(1, Math.floor((road.width + 0.2) / MIN_LANE_M));
      return (Math.floor(random() * lanes) + 0.5) * (road.width / lanes) - road.width / 2;
    }
    if (road.width >= 13) return road.width * (random() < 0.5 ? 0.125 : 0.375);
    return isParkedOn ? 1.05 : road.width / 4;
  };
  const pick = <T,>(options: readonly T[], weightOf: (option: T) => number): T | null => {
    let left = random() * options.reduce((sum, option) => sum + weightOf(option), 0);
    return options.find((option) => (left -= weightOf(option)) <= 0) ?? options[options.length - 1] ?? null;
  };
  const choose = (leg: Leg, isBus: boolean): Leg | null => {
    const from = poseOn(leg, Infinity), options = leaving[endOf(leg)].filter((option) => option.road !== leg.road);
    return pick(options, (option) => {
      const { dx, dz } = poseOn(option, 0), road = roads[option.road];
      const bend = dx * from.dx + dz * from.dz;
      return (BUSY[road.roadClass] ?? 0.1) * (bend < -0.6 ? 0.02 : bend > 0.7 ? 3 : 1) * (isBus && road.width < 6.4 ? 0.02 : 1);
    });
  };
  const spawn = (driver: Driver, focus: { x: number; z: number }): void => {
    for (let tries = 0; tries < 60 && roads.length > 0; tries++) {
      const road = Math.floor(random() * roads.length), { line, roadClass, oneWay, width } = roads[road];
      if (Math.hypot(line[0] - focus.x, line[1] - focus.z) > REACH_M * 0.95 || lengths[road] < 12 || random() * 7 > (BUSY[roadClass] ?? 0) || (isLong(driver) && width < 9)) continue;
      driver.leg = { road, isReversed: !oneWay && random() < 0.5 };
      driver.at = random() * lengths[road];
      driver.before = null;
      driver.next = choose(driver.leg, isLong(driver));
      driver.side = driver.lane = laneSide(roads[road]);
      driver.speed = 5;
      driver.waited = driver.overlapped = driver.stood = driver.dwell = 0;
      driver.served = -1;
      driver.queue = Infinity;
      place(driver);
      const isFree = drivers.every((other) => other === driver || Math.hypot(other.x - driver.x, other.z - driver.z) > (driver.length + other.length) / 2 + 3);
      if (isFree) return;
    }
    // No room anywhere near: wait out of sight and try again on the next step.
    driver.x = driver.z = 1e6;
  };
  /** A point on the driver's path, which runs on over the ends of the road it is on. */
  const pathPoint = (driver: Driver, at: number): [number, number] => {
    const length = lengths[driver.leg.road];
    let leg = driver.leg, on = at;
    if (at < 0 && driver.before) { leg = driver.before; on = lengths[leg.road] + at; }
    if (at > length && driver.next) { leg = driver.next; on = at - length; }
    const { x, z, dx, dz } = poseOn(leg, on);
    return [x - dz * driver.side, z + dx * driver.side];
  };
  const place = (driver: Driver): void => {
    const reach = isLong(driver) ? CORNER_M + 1.5 : CORNER_M;
    const [ax, az] = pathPoint(driver, driver.at - reach), [bx, bz] = pathPoint(driver, driver.at + reach);
    driver.x = (ax + bx) / 2;
    driver.z = (az + bz) / 2;
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 0.5) return;
    driver.dx = (bx - ax) / length;
    driver.dz = (bz - az) / length;
    driver.turn = Math.atan2(driver.dz, driver.dx);
  };

  // Kinds are dealt out evenly, so that the shares also hold for a small number of cars.
  const kinds = kindsOf(MOVING), drivers = Array.from({ length: amount }, (_, i): Driver => {
    const kind = pickByShare(kinds, (i * 0.618034) % 1);
    return {
      kind, colour: pickByShare(COLOURS, random()), x: 1e6, z: 1e6, turn: 0, leg: { road: 0, isReversed: false }, next: null, before: null,
      at: 0, speed: 0, side: 0, lane: 0, length: LENGTHS[kind], waited: 0, queue: Infinity, stood: 0, overlapped: 0, dx: 1, dz: 0, dwell: 0, served: -1,
    };
  });


  const yieldsOn = new Map<number, { at: number; crossing: number }[]>();
  for (const { road, isReversed, at, crossing } of city.street.yields) {
    const key = road * 2 + Number(isReversed), own = yieldsOn.get(key);
    if (own) own.push({ at, crossing });
    else yieldsOn.set(key, [{ at, crossing }]);
  }
  /** Metres to the first crossing ahead that people are on. */
  const roomToPeople = ({ leg, next, at, length }: Driver): number => {
    let room = Infinity;
    for (const [on, before] of [[leg, -at], [next, lengths[leg.road] - at]] as const) {
      for (const place of (on && yieldsOn.get(on.road * 2 + Number(on.isReversed))) ?? []) {
        const left = before + place.at - length / 2 - 0.3;
        if (left > -0.8 && left < room && crossed.has(place.crossing)) room = Math.max(0, left);
      }
    }
    return room;
  };
  /** The stop line in front of the driver, on this road or at the start of the next, and the metres to it from the bumper. */
  const lineAhead = (driver: Driver): { toLine: number; isRed: boolean } | null => {
    const { leg, next, at, length } = driver;
    for (const [on, before] of [[leg, -at], [next, lengths[leg.road] - at]] as const) {
      for (const line of (on && stopsOn.get(on.road * 2 + Number(on.isReversed))) ?? []) {
        const toLine = before + line.at - length / 2 - 0.5;
        if (toLine > -1) return { toLine, isRed: !isGreen(line.node, line.dx, line.dz) };
      }
    }
    return null;
  };
  /** The next stop of a bus, on this road or at the start of the next, and the metres to it. */
  const haltAhead = ({ leg, next, at, served }: Driver): { halt: BusHalt; left: number } | null => {
    for (const [on, before] of [[leg, -at], [next, lengths[leg.road] - at]] as const) {
      for (const halt of (on && haltsOn.get(on.road * 2 + Number(on.isReversed))) ?? []) {
        const left = before + halt.at;
        if (left > -0.6 && halt.stop !== served) return { halt, left };
      }
    }
    return null;
  };
  const roomAhead = (driver: Driver): { room: number; queue: number } => {
    let room = Infinity, queue = Infinity;
    for (const other of drivers) {
      const ox = other.x - driver.x, oz = other.z - driver.z;
      if (other === driver || Math.abs(ox) > 26 || Math.abs(oz) > 26) continue;
      const ahead = ox * driver.dx + oz * driver.dz, beside = Math.abs(oz * driver.dx - ox * driver.dz);
      if (ahead > 0 && beside < 1.7 && driver.dx * other.dx + driver.dz * other.dz > -0.5) {
        const left = ahead - (driver.length + other.length) / 2;
        if (left < room) [room, queue] = [left, other.queue];
      }
    }
    for (let i = 0; i < guests.count; i++) {
      const guest = guests.vehicles[i], ox = guest.x - driver.x, oz = guest.z - driver.z;
      if (Math.abs(ox) > 26 || Math.abs(oz) > 26) continue;
      const ahead = ox * driver.dx + oz * driver.dz, beside = Math.abs(oz * driver.dx - ox * driver.dz), apart = Math.abs(ahead) - (driver.length + guest.length) / 2;
      // A guest does not wait for anyone, so whoever it drives into counts as overlapped, also from behind.
      if (beside < 1.7 && (apart < -1 || (ahead > 0 && driver.dx * Math.cos(guest.turn) + driver.dz * Math.sin(guest.turn) > -0.5)) && apart < room) [room, queue] = [apart, Infinity];
    }
    return { room, queue };
  };

  const step: Traffic["step"] = (seconds, focus) => {
    clock += seconds;
    for (const driver of drivers) {
      if (guests.isOn && driver.kind === "bus") { driver.x = driver.z = 1e6; continue; }
      if (driver.dwell > 0) {
        driver.dwell = Math.max(0, driver.dwell - seconds);
        // Those behind wait for something that will end.
        driver.speed = driver.waited = driver.stood = driver.queue = 0;
        continue;
      }
      if (Math.hypot(driver.x - focus.x, driver.z - focus.z) > REACH_M || driver.waited > STUCK_S || driver.stood > STAND_S || driver.overlapped > OVERLAP_S) { spawn(driver, focus); continue; }
      const { road } = driver.leg, length = lengths[road], toEnd = length - driver.at;
      const ahead = roomAhead(driver);
      driver.overlapped = ahead.room < -1 ? driver.overlapped + seconds : 0;
      let room = driver.waited > PATIENCE_S && ahead.queue >= QUEUE_MAX ? Infinity : ahead.room - 1.6;
      const line = lineAhead(driver);
      if (line?.isRed) room = Math.min(room, Math.max(0, line.toLine));
      const toPeople = roomToPeople(driver);
      room = Math.min(room, toPeople);
      const halt = driver.kind === "bus" ? haltAhead(driver) : null;
      if (halt) room = Math.min(room, Math.max(0, halt.left));
      const limit = (roads[road].speedKmh / 3.6) * (isLong(driver) ? 0.7 : 0.82), isTurning = toEnd < 9 && driver.next && turnSharpness(driver) > 0.35;
      const wanted = Math.min(isTurning ? 4.5 : limit, Math.sqrt(Math.max(0, 2 * BRAKE * 0.5 * room)));
      driver.speed += Math.max(-BRAKE * seconds, Math.min(PULL * seconds, wanted - driver.speed));
      if (room <= 0.2) driver.speed = 0;
      if (halt && halt.left < 0.35) [driver.dwell, driver.served, driver.speed] = [BUS_DWELL_S, halt.halt.stop, 0];
      driver.queue = (line !== null && line.isRed && line.toLine < 6) || toPeople < 6 ? 0 : ahead.room < 8 ? ahead.queue + 1 : Infinity;
      driver.stood = driver.speed > 0.5 ? 0 : driver.stood + seconds;
      driver.waited = driver.speed > 2 ? 0 : driver.queue <= QUEUE_MAX ? driver.waited : driver.waited + seconds;
      driver.at += driver.speed * seconds;
      driver.side += ((halt && halt.left < PULL_IN_M ? halt.halt.side : driver.lane) - driver.side) * Math.min(1, seconds * 1.1);
      if (driver.at >= length) {
        if (!driver.next) { spawn(driver, focus); continue; }
        driver.before = driver.leg;
        driver.leg = driver.next;
        driver.at -= length;
        driver.served = -1;
        driver.next = choose(driver.leg, isLong(driver));
        if (roads[driver.leg.road].width !== roads[driver.before.road].width || roads[driver.leg.road].oneWay !== roads[driver.before.road].oneWay) driver.lane = laneSide(roads[driver.leg.road]);
      }
      place(driver);
    }
  };
  const turnSharpness = (driver: Driver): number => {
    if (!driver.next) return 0;
    const a = poseOn(driver.leg, Infinity), b = poseOn(driver.next, 0);
    return 1 - (a.dx * b.dx + a.dz * b.dz);
  };
  return { vehicles: drivers, step, isGreen, lightAt, canWalk };
}
