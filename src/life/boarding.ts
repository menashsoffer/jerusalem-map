import { randomFrom } from "../data/random";
import type { CabinShape } from "../scene/cabinShapes";
import { TRAM_CABINS } from "../scene/tram";
import { BUS_CABIN } from "../scene/vehicles";
import type { Place } from "./places";
import type { Vehicle } from "./traffic";
import type { Train } from "./trams";

/** One car of a tram, or a bus, with who is in it. */
export interface Cabin {
  isBus: boolean; shape: CabinShape; seats: boolean[]; /** How far the doors are open, 0 to 1, on the right and on the left. */ open: [right: number, left: number];
  readonly at: { readonly x: number; readonly z: number; readonly turn: number };
  /** Changes with every person who gets in or out. */
  version: number;
}
export interface Door { x: number; z: number; /** Points out of the vehicle. */ dx: number; dz: number; cabin: Cabin }
/** A vehicle that stands at a place with open doors. */
export interface Call { key: string; place: number; doors: readonly Door[]; /** Seconds until the doors close. Infinity when nobody knows. */ left: number }

export interface Boarding {
  /** The cabins near the focus. */
  readonly cabins: readonly Cabin[];
  readonly calls: readonly Call[];
  step(seconds: number, focus: { x: number; z: number }): void;
}

export const CABIN_REACH_M = 150;
/** Doors take this long. */
const DOOR_S = 1.1;
const CLOSE_BEFORE_S = 2.2;
/** A real bus counts as standing below this speed, after this long. */
const STANDS_BELOW = 0.08;
/** Above this speed no door is open, however it came to be. */
const SHUT_ABOVE = 0.5;
const STANDS_AFTER_S = 0.8;
/** The shelter lies beside the bus: metres ahead of its middle, and to its right. */
const BESIDE = { ahead: 7, near: 1.2, far: 8.5 };
const FILLED = { least: 0.3, more: 0.45 };

interface Car extends Cabin { at: { x: number; z: number; turn: number } }
interface Bus extends Car { wasX: number; wasZ: number; stood: number; seen: number }

/** Doors and passengers of the trams and buses. All of it is invented, also on a real bus: it only opens its doors, and is never moved or held. */
export function createBoarding(trains: readonly Train[], buses: readonly (Vehicle | null)[], places: readonly Place[], hasRiders = true): Boarding {
  const random = randomFrom("passengers");
  const newCar = (shape: CabinShape, at: Car["at"], isBus: boolean): Car => {
    const share = FILLED.least + random() * FILLED.more;
    return { isBus, shape, at, seats: shape.seats.map(({ isStanding }, i) => (isBus && i === 0) || (hasRiders && random() < (isStanding ? share * 0.6 : share))), open: [0, 0], version: 0 };
  };
  const carsOf = trains.map(({ cars }) => cars.map((car) => newCar(TRAM_CABINS[car.kind], car, false)));
  const known = new Map<string, Bus>(), cabins: Car[] = [], calls: Call[] = [];
  const platformOf = new Map(places.flatMap((place, i) => (place.kind === "tram" ? [[`${place.rail}/${place.stop}`, i] as const] : [])));
  const stops = places.flatMap((place, i) => (place.kind === "bus" ? [{ place, i }] : []));
  let clock = 0;

  const move = (car: Car, side: 0 | 1, isOpen: boolean, seconds: number): void => {
    car.open[side] = Math.min(1, Math.max(0, car.open[side] + ((isOpen ? 1 : -1) * seconds) / DOOR_S));
  };
  const doorsOf = (car: Car, side: 0 | 1): Door[] => {
    const { x, z, turn } = car.at, c = Math.cos(turn), s = Math.sin(turn), out = side === 0 ? 1 : -1;
    return car.shape.doors.filter((door) => door.z * out > 0).map((door) => ({ x: x + c * door.x - s * door.z, z: z + s * door.x + c * door.z, dx: -s * out, dz: c * out, cabin: car }));
  };
  const stopBeside = ({ x, z, turn }: Vehicle): number => {
    const dx = Math.cos(turn), dz = Math.sin(turn);
    let best = -1, least = BESIDE.ahead;
    for (const { place, i } of stops) {
      const ox = place.x - x, oz = place.z - z, ahead = Math.abs(ox * dx + oz * dz), beside = oz * dx - ox * dz;
      if (ahead < least && beside > BESIDE.near && beside < BESIDE.far) [best, least] = [i, ahead];
    }
    return best;
  };

  return {
    cabins, calls,
    step: (seconds, focus) => {
      clock += seconds;
      cabins.length = calls.length = 0;
      const isNear = ({ x, z }: { x: number; z: number }): boolean => Math.hypot(x - focus.x, z - focus.z) < CABIN_REACH_M;
      trains.forEach(({ halt, left }, t) => {
        const place = halt ? platformOf.get(`${halt.rail}/${halt.stop}`) : undefined, isOpen = place !== undefined && left > CLOSE_BEFORE_S, doors: Door[] = [];
        for (const car of carsOf[t]) {
          // A car that is turned around has the platform on its other side.
          const { dx = 0, dz = 0 } = place === undefined ? {} : places[place], isRight = -Math.sin(car.at.turn) * dx + Math.cos(car.at.turn) * dz > 0;
          move(car, 0, isOpen && isRight, seconds);
          move(car, 1, isOpen && !isRight, seconds);
          if (isNear(car.at)) cabins.push(car);
          if (isOpen && car.open[isRight ? 0 : 1] === 1) doors.push(...doorsOf(car, isRight ? 0 : 1));
        }
        if (place !== undefined && doors.length > 0) calls.push({ key: `tram ${t}`, place, doors, left: left - CLOSE_BEFORE_S });
      });
      buses.forEach((vehicle, i) => {
        if (!vehicle || vehicle.x > 1e5 || !isNear(vehicle)) return;
        const key = vehicle.key ?? `invented ${i}`;
        let bus = known.get(key);
        if (!bus) known.set(key, (bus = { ...newCar(BUS_CABIN, { x: 0, z: 0, turn: 0 }, true), wasX: vehicle.x, wasZ: vehicle.z, stood: 0, seen: clock }));
        // After a while out of sight nobody knows whether it stood in between.
        const isBack = clock - bus.seen > 1, moved = Math.hypot(vehicle.x - bus.wasX, vehicle.z - bus.wasZ), speed = seconds > 0 ? moved / seconds : moved > 0.02 ? Infinity : 0;
        bus.stood = isBack || speed > STANDS_BELOW ? 0 : bus.stood + seconds;
        [bus.wasX, bus.wasZ, bus.seen] = [vehicle.x, vehicle.z, clock];
        [bus.at.x, bus.at.z, bus.at.turn] = [vehicle.x, vehicle.z, vehicle.turn];
        const left = vehicle.dwell === undefined ? Infinity : vehicle.dwell - CLOSE_BEFORE_S, place = bus.stood > STANDS_AFTER_S && left > 0 ? stopBeside(vehicle) : -1;
        move(bus, 0, place >= 0, seconds);
        // A bus that drives off never does so with open doors, also while everything else stands still.
        if (speed > SHUT_ABOVE) bus.open[0] = 0;
        cabins.push(bus);
        if (place >= 0 && bus.open[0] === 1) calls.push({ key, place, doors: doorsOf(bus, 0), left });
      });
      for (const [key, { seen }] of known) if (clock - seen > 120) known.delete(key);
    },
  };
}

/** Someone takes a free seat. */
export function getIn(cabin: Cabin, luck: number): void {
  const free = cabin.seats.flatMap((isTaken, i) => (isTaken ? [] : [i]));
  if (free.length === 0) return;
  cabin.seats[free[Math.floor(luck * free.length)]] = true;
  cabin.version += 1;
}
/** Someone leaves a seat. False when nobody is left to get out. The first seat of a bus is the driver's. */
export function getOut(cabin: Cabin, luck: number): boolean {
  const taken = cabin.seats.flatMap((isTaken, i) => (isTaken && !(i === 0 && cabin.isBus) ? [i] : []));
  if (taken.length === 0) return false;
  cabin.seats[taken[Math.floor(luck * taken.length)]] = false;
  cabin.version += 1;
  return true;
}
