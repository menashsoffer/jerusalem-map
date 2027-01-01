import type { City } from "../data/cityData";
import { randomFrom } from "../data/random";
import { poseAt } from "../scene/markings";
import { canRide } from "./figures";

export interface Walker { x: number; z: number; turn: number; style: number }
interface Path { line: Float32Array; length: number; /** People keep between these distances from the line. */ from: number; to: number; isBusy: boolean; /** Set for the way over a painted crossing. */ crossing: number | null }
interface Person extends Walker { path: number; at: number; side: number; direction: 1 | -1; speed: number; isWaiting: boolean; /** Seconds left to stand after a crossing. */ rest: number; /** Someone else moves this person now. */ isLent: boolean; /** On the way back to the path: metres off it. */ offX: number; offZ: number; /** Comes from a platform between two roads, and goes on along the pavement once over the crossing. */ isPassing: boolean; /** Got off somewhere here: goes from pavement to pavement, so that a stop does not fill the street beside it. */ roams: boolean }

export interface Walkers {
  people: readonly Walker[];
  step(seconds: number, focus: { x: number; z: number }): void;
  /** Lends out someone who can ride, walks near a place and can get there in a straight line; with `mayCrossTracks` also over a track, or from a crossing. */
  borrow(x: number, z: number, reach: number, mayCrossTracks?: boolean): Walker | null;
  /** Lends out whoever is farthest from here, but only from out of sight. */
  borrowFar(x: number, z: number): Walker | null;
  /** The person walks on from where they stand. False when there is no pavement that they can reach from there. */
  giveBack(walker: Walker, mayCrossTracks?: boolean): boolean;
  /** The person starts again anywhere. */
  drop(walker: Walker): void;
  /** Whether nothing stands between two places. */
  isClear(ax: number, az: number, bx: number, bz: number): boolean;
}

const REACH_M = 170;
const KERB_M = 1.2;
const TRACKS_WIDE_M = 9;
/** Seconds that people stand at the kerb before they cross back, so that cars get their turn. */
const REST_S = [9, 26] as const;
/** Without lights people set out in groups: during the first seconds of every period. */
const GROUP_S = { every: 24, open: 4 };
/** From here on nobody notices that a person is gone. */
const OUT_OF_SIGHT_M = 95;
const JOIN_M = 30;
/** People join a path a step past its end, or they would turn back at once. */
const PATH_END_M = 1.2;
/** At the end of a pavement the next one, or a crossing, starts at most this far away. */
const NEXT_M = 10, NEXT_CROSSING_M = 5;
const JOIN_SPEED = 1.3;
/** A crossing beside the end of a platform starts at most this far from it. */
const CROSSING_JOIN_M = 14;

const lengthOf = (line: Float32Array): number => {
  let sum = 0;
  for (let i = 0; i + 3 < line.length; i += 2) sum += Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]);
  return sum;
};

export interface Ground {
  roofAt(x: number, z: number): number | null;
  /** Asphalt and tracks. */
  isRoad(x: number, z: number): boolean;
  /** Only the asphalt, for people who cross the tracks beside a platform. */
  isAsphalt?(x: number, z: number): boolean;
  /** Whether people may start over a crossing now. */
  canCross(crossing: number): boolean;
}

/** Whether the way over a crossing, with a little more at both ends, leads over a track. */
export function touchesTrack({ x, z, turn, wide }: { x: number; z: number; turn: number; wide: number }, isTrack: (x: number, z: number) => boolean): boolean {
  const reach = wide / 2 + KERB_M + TRACKS_WIDE_M;
  for (let on = -reach; on <= reach; on += 0.5) if (isTrack(x - Math.sin(turn) * on, z + Math.cos(turn) * on)) return true;
  return false;
}

/** People on the pavements, in the pedestrian streets and on the crossings. Invented, for looks only. `crossed` receives the crossings in use. */
export function createWalkers(city: City, { roofAt, isRoad, isAsphalt = isRoad, canCross }: Ground, crossed: Set<number>, amount: number): Walkers {
  const random = randomFrom("walkers"), paths: Path[] = [];
  for (const { kind, width, line, isBusy = width > 5 } of city.lines) {
    if (kind === "walk") paths.push({ line, length: lengthOf(line), from: -width * 0.36, to: width * 0.36, isBusy, crossing: null });
  }
  for (const { line, width, roadClass } of city.roads) {
    if (roadClass === "service" || roadClass === "living_street") continue;
    for (const side of [-1, 1]) paths.push({ line, length: lengthOf(line), from: side * (width / 2 + 0.75), to: side * (width / 2 + 1.8), isBusy: roadClass !== "residential", crossing: null });
  }
  city.street.crossings.forEach(({ x, z, turn, wide, deep, ends }, crossing) => {
    if (!ends[0] || !ends[1]) return;
    const reach = wide / 2 + KERB_M, ax = -Math.sin(turn) * reach, az = Math.cos(turn) * reach;
    // Nobody waits on a track: where one runs beside the road, the way starts behind it.
    const behindTracks = (side: 1 | -1): number => {
      const isOnTrack = (extra: number): boolean => { const share = side * (1 + extra / reach); return [-0.35, 0, 0.35].some((aside) => { const px = x + ax * share + Math.cos(turn) * deep * aside, pz = z + az * share + Math.sin(turn) * deep * aside; return isRoad(px, pz) && !isAsphalt(px, pz); }); };
      let extra = 0;
      while (extra < TRACKS_WIDE_M && isOnTrack(extra)) extra += 0.5;
      return side * (1 + (extra < TRACKS_WIDE_M ? extra : 0) / reach);
    };
    const start = behindTracks(-1), end = behindTracks(1);
    paths.push({ line: Float32Array.from([x + ax * start, z + az * start, x + ax * end, z + az * end]), length: reach * (end - start), from: -deep * 0.35, to: deep * 0.35, isBusy: true, crossing });
  });
  const people = Array.from({ length: amount }, (): Person => ({
    x: 1e6, z: 1e6, turn: 0, style: Math.floor(random() * 1000), path: 0, at: 0, side: 0, direction: 1, speed: 1, isWaiting: false, rest: 0, isLent: false, offX: 0, offZ: 0, isPassing: false, roams: false,
  }));
  const place = (person: Person): void => {
    const { x, z, dx, dz } = poseAt(paths[person.path].line, person.at);
    person.x = x - dz * person.side;
    person.z = z + dx * person.side;
    person.turn = Math.atan2(dz * person.direction, dx * person.direction);
  };
  let clock = 0;
  const isGroupLeaving = (crossing: number): boolean => city.street.crossings[crossing].hasLights || (clock + crossing * 5.3) % GROUP_S.every < GROUP_S.open;
  const near: number[] = [];
  let nearX = Infinity, nearZ = Infinity;
  const spawn = (person: Person): void => {
    if (near.length === 0) return;
    let path = near[Math.floor(random() * near.length)];
    if (!paths[path].isBusy) path = near[Math.floor(random() * near.length)];
    const { length, from, to, crossing } = paths[path];
    Object.assign(person, { path, isWaiting: crossing !== null, rest: crossing === null ? 0 : random() * REST_S[1], at: crossing !== null ? 0 : random() * length, side: from + random() * (to - from), direction: crossing !== null || random() < 0.5 ? 1 : -1, speed: 0.9 + random() * 0.6, offX: 0, offZ: 0, isPassing: false, roams: false });
    place(person);
  };
  const isClear = (ax: number, az: number, bx: number, bz: number, isBarred = isRoad): boolean => {
    const count = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.7));
    for (let i = 0; i <= count; i++) {
      const x = ax + ((bx - ax) * i) / count, z = az + ((bz - az) * i) / count;
      if (roofAt(x, z) !== null || isBarred(x, z)) return false;
    }
    return true;
  };
  /** Sends someone from where they are to the nearest pavement in a straight line, or to a crossing at the end of a platform. */
  const join = (person: Person, { mayCrossTracks = false, reach = JOIN_M, crossingReach = 0, isNext = false }: { mayCrossTracks?: boolean; reach?: number; crossingReach?: number; /** The choice is free, but not the path that they are on. */ isNext?: boolean } = {}): boolean => {
    const options: { path: number; at: number; side: number; far: number; direction: 1 | -1 }[] = [];
    for (const path of new Set(near)) {
      if (isNext && path === person.path) continue;
      const { line, length, from, to, crossing } = paths[path];
      if (crossing !== null) {
        for (const [x, z, at, direction] of [[line[0], line[1], 0, 1], [line[2], line[3], length, -1]] as const) {
          const far = Math.hypot(x - person.x, z - person.z);
          // Pavements come first.
          if (far < crossingReach) options.push({ path, at, side: from + random() * (to - from), far: isNext ? random() * reach : far + JOIN_M, direction });
        }
        continue;
      }
      if (length < PATH_END_M * 3) continue;
      let along = 0;
      for (let i = 0; i + 3 < line.length; i += 2) {
        const dx = line[i + 2] - line[i], dz = line[i + 3] - line[i + 1], long = Math.hypot(dx, dz) || 1;
        const on = Math.min(long, Math.max(0, ((person.x - line[i]) * dx + (person.z - line[i + 1]) * dz) / long)), at = Math.min(length - PATH_END_M, Math.max(PATH_END_M, along + on));
        along += long;
        const side = from + random() * (to - from), pose = poseAt(line, at), far = Math.hypot(pose.x - pose.dz * side - person.x, pose.z + pose.dx * side - person.z);
        // Towards the farther end.
        if (far < reach) options.push({ path, at, side, far: isNext ? random() * reach : far, direction: (isNext ? at < length / 2 : random() < 0.5) ? 1 : -1 });
      }
    }
    options.sort((a, b) => a.far - b.far);
    for (const { path, at, side, direction } of options.slice(0, 12)) {
      const { x, z } = person, old = { path: person.path, at: person.at, side: person.side }, isCrossing = paths[path].crossing !== null;
      Object.assign(person, { path, at, side });
      place(person);
      const [toX, toZ] = [person.x, person.z];
      if (isClear(x, z, toX, toZ, mayCrossTracks ? isAsphalt : isRoad) && (isCrossing || !isRoad(toX, toZ))) {
        Object.assign(person, { isLent: false, isWaiting: isCrossing, rest: 0, isPassing: isCrossing, roams: true, direction, offX: x - toX, offZ: z - toZ, x, z });
        return true;
      }
      Object.assign(person, old, { x, z });
    }
    return false;
  };
  const isStrolling = ({ isLent, isWaiting, path, offX, offZ, x }: Person): boolean => !isLent && !isWaiting && offX === 0 && offZ === 0 && x < 1e5 && paths[path].crossing === null;

  return {
    people, isClear: (ax, az, bx, bz) => isClear(ax, az, bx, bz),
    borrow: (x, z, reach, mayCrossTracks = false) => {
      // Whoever has just come over the crossing rests there; those who wait without a rest have just got off.
      const isAtCrossing = ({ isLent, isWaiting, rest, path }: Person): boolean => mayCrossTracks && !isLent && isWaiting && rest > 0 && paths[path].crossing !== null;
      const close = people.filter((person) => canRide(person.style) && (isStrolling(person) || isAtCrossing(person)) && Math.hypot(person.x - x, person.z - z) < reach).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
      const found = close.find((person) => isClear(person.x, person.z, x, z, mayCrossTracks ? isAsphalt : isRoad)) ?? null;
      if (found) found.isLent = true;
      return found;
    },
    borrowFar: (x, z) => {
      let found: Person | null = null, most = OUT_OF_SIGHT_M;
      for (const person of people) {
        const far = Math.hypot(person.x - x, person.z - z);
        if (!person.isLent && far > most && canRide(person.style)) [found, most] = [person, far];
      }
      if (found) found.isLent = true;
      return found;
    },
    giveBack: (walker, mayCrossTracks = false) => join(walker as Person, { mayCrossTracks, crossingReach: mayCrossTracks ? CROSSING_JOIN_M : 0 }),
    drop: (walker) => { Object.assign(walker as Person, { isLent: false, isWaiting: false, isPassing: false, roams: false, offX: 0, offZ: 0, x: 1e6, z: 1e6 }); },
    step: (seconds, focus) => {
      if (Math.hypot(focus.x - nearX, focus.z - nearZ) > 30) {
        [nearX, nearZ] = [focus.x, focus.z];
        near.length = 0;
        const isBlocked = ({ line, length, from, to }: Path, share: number): boolean => {
          const { x, z, dx, dz } = poseAt(line, length * share), side = (from + to) / 2, px = x - dz * side, pz = z + dx * side;
          return roofAt(px, pz) !== null || isRoad(px, pz);
        };
        paths.forEach((path, i) => {
          const { line, length } = path, middle = poseAt(line, length / 2);
          if (Math.hypot(middle.x - focus.x, middle.z - focus.z) >= REACH_M) return;
          if (path.crossing === null && [0.2, 0.35, 0.5, 0.65, 0.8].some((share) => isBlocked(path, share))) return;
          // Longer streets hold more people, so they are listed more often.
          for (let part = 8; part < (path.crossing === null ? length : 20); part += 12) near.push(i);
        });
      }
      clock += seconds;
      crossed.clear();
      for (const person of people) {
        if (person.isLent) continue;
        if (Math.hypot(person.x - focus.x, person.z - focus.z) > REACH_M * 1.25) { spawn(person); continue; }
        const { crossing } = paths[person.path];
        const off = Math.hypot(person.offX, person.offZ);
        if (off > 0) {
          const share = Math.max(0, 1 - (JOIN_SPEED * seconds) / off), turn = Math.atan2(-person.offZ, -person.offX);
          person.offX *= share;
          person.offZ *= share;
          place(person);
          person.x += person.offX;
          person.z += person.offZ;
          if (share > 0) person.turn = turn;
          continue;
        }
        if (person.isWaiting) {
          person.rest -= seconds;
          if (crossing === null || person.rest > 0 || !canCross(crossing) || !isGroupLeaving(crossing)) continue;
          person.isWaiting = false;
        }
        person.at += person.speed * person.direction * seconds;
        if (person.at < 0 || person.at > paths[person.path].length) {
          person.at = Math.min(Math.max(person.at, 0), paths[person.path].length);
          if (person.isPassing || (person.roams && crossing === null)) {
            place(person);
            if (join(person, person.isPassing ? {} : { reach: NEXT_M, crossingReach: NEXT_CROSSING_M, isNext: true })) continue;
          }
          person.direction = person.direction === 1 ? -1 : 1;
          person.isWaiting = crossing !== null;
          person.rest = REST_S[0] + random() * (REST_S[1] - REST_S[0]);
        }
        place(person);
        if (crossing !== null) {
          if (!person.isWaiting) crossed.add(crossing);
          continue;
        }
        // A pavement that ends at a wall or at the road is a dead end: turn back.
        const isStuck = (): boolean => roofAt(person.x, person.z) !== null || isRoad(person.x, person.z);
        if (isStuck()) {
          person.direction = person.direction === 1 ? -1 : 1;
          person.at += person.speed * person.direction * seconds * 2;
          place(person);
          if (isStuck()) spawn(person);
        }
      }
    },
  };
}
