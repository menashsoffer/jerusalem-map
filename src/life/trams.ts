import type { City } from "../data/cityData";
import { poseAt } from "../scene/markings";
import { TRAM_LENGTH_M, TRAM_PAIR, type TramSection } from "../scene/tram";

export interface TramCar { kind: TramSection; hasPantograph: boolean; x: number; z: number; turn: number }
/** A whole tram. `halt` is the stop that it stands at: which of the rails, and which of the stops along it. */
export interface Train { cars: readonly TramCar[]; halt: { rail: number; stop: number } | null; /** Seconds until it goes on. */ left: number }
export interface Trams { cars: readonly TramCar[]; trains: readonly Train[]; step(seconds: number): void }

const PER_TRACK = 3;
const CRUISE = 8.3;
const PULL = 1;
const BRAKE = 1.1;
/** Doors open, people change and doors close. Invented, like the times of the trams. */
export const DWELL_S = 18;
/** Free track behind the tram in front. */
const GAP_M = 45;
/** From the middle of a section to its wheels, as a share of its length. */
const WHEELS = 0.34;
const LENGTH: Record<TramSection, number> = { cab: 8, long: 5.9, short: 4.1 };

interface Tram { /** Metres along the track to its front. */ at: number; speed: number; wait: number; served: number }

/** Someone needs about this long to cross both tracks. */
const CROSSING_S = 9;
/** A tram covers less than this in that time. */
const COMING_M = 80;
const TOUCHES_M = 6;

/** Whether nobody who crosses the tracks here now will meet a tram. */
export function isTrackFree(trains: readonly Train[], x: number, z: number): boolean {
  return trains.every(({ cars, halt, left }) => {
    const reach = halt && left > CROSSING_S ? TOUCHES_M : COMING_M;
    return cars.every((car) => Math.hypot(car.x - x, car.z - z) > reach);
  });
}

/** Trams that drive the mapped tracks and halt at the mapped stops. Their times are invented. */
export function createTrams(city: City): Trams {
  const { rails, railStops } = city.street;
  const tracks = rails.map((line, i) => {
    let length = 0;
    for (let k = 0; k + 3 < line.length; k += 2) length += Math.hypot(line[k + 2] - line[k], line[k + 3] - line[k + 1]);
    // The middle of the tram halts at the middle of the platform.
    const stops = railStops[i].map((at) => at + TRAM_LENGTH_M / 2).filter((at) => at < length);
    const loop = length + TRAM_LENGTH_M;
    const trams = Array.from({ length: PER_TRACK }, (_, k): Tram => ({ at: ((k + 0.4 + i * 0.13) / PER_TRACK) * loop, speed: CRUISE, wait: 0, served: -1 }));
    return { rail: i, line, length, stops, loop, trams };
  }).filter(({ length }) => length > 500);
  const cars = tracks.flatMap(({ trams }) => trams.flatMap(() => TRAM_PAIR.map(({ kind, hasPantograph }): TramCar => ({ kind, hasPantograph, x: 1e6, z: 1e6, turn: 0 }))));

  const trains = tracks.flatMap(({ trams }) => trams).map((_, i): Train => ({ cars: cars.slice(i * TRAM_PAIR.length, (i + 1) * TRAM_PAIR.length), halt: null, left: 0 }));

  return {
    cars, trains,
    step: (seconds) => {
      let slot = 0;
      for (const { rail, line, length, stops, loop, trams } of tracks) {
        for (const tram of trams) {
          const train = trains[slot / TRAM_PAIR.length];
          const stop = stops.find((at) => at > tram.at - 1 && at !== tram.served) ?? Infinity;
          const ahead = Math.min(...trams.filter((other) => other !== tram).map((other) => (other.at - tram.at + loop) % loop)) - TRAM_LENGTH_M - GAP_M;
          if (tram.wait > 0) tram.wait -= seconds;
          else {
            const room = Math.max(0, Math.min(stop - tram.at, ahead)), wanted = Math.min(CRUISE, Math.sqrt(2 * BRAKE * room) + 0.15 * Number(room > 0.3));
            tram.speed += Math.max(-BRAKE * 1.6 * seconds, Math.min(PULL * seconds, wanted - tram.speed));
            tram.at += Math.min(Math.max(0, tram.speed) * seconds, room);
            if (stop - tram.at < 0.35) [tram.wait, tram.served, tram.speed] = [DWELL_S, stop, 0];
            if (tram.at >= loop) [tram.at, tram.served] = [tram.at - loop, -1];
          }
          train.left = Math.max(0, tram.wait);
          train.halt = tram.wait > 0 ? { rail, stop: stops.indexOf(tram.served) } : null;
          for (const { kind, behind, isTurned } of TRAM_PAIR) {
            const car = cars[slot++], on = tram.at - behind, half = LENGTH[kind] / 2;
            if (on < half || on > length - half) { car.x = car.z = 1e6; continue; }
            const a = poseAt(line, on + LENGTH[kind] * WHEELS), b = poseAt(line, on - LENGTH[kind] * WHEELS);
            car.x = (a.x + b.x) / 2;
            car.z = (a.z + b.z) / 2;
            car.turn = Math.atan2(a.z - b.z, a.x - b.x) + (isTurned ? Math.PI : 0);
          }
        }
      }
    },
  };
}
