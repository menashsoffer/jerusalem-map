import { randomFrom } from "../data/random";
import { getIn, getOut, type Call, type Door } from "./boarding";
import type { Place } from "./places";
import type { Walker, Walkers } from "./walkers";

export interface Riders {
  /** People who wait, get on or get off now, for the tests and for measuring. */
  readonly counts: { waiting: number; boarded: number; left: number; inside: number };
  step(seconds: number, focus: { x: number; z: number }, calls: readonly Call[]): void;
}

const REACH_M = 120;
const SPEED = 1.35;
/** People come from the pavement beside a stop, one at a time. */
const COME_FROM_M = 24;
/** From the crossing or the pavement beside the end of a platform. */
const END_FROM_M = 16;
const COME_EVERY_S = [3, 9] as const;
/** Farther away than this people just stand there, without anyone seeing them come. */
const UNSEEN_M = 70;
/** People wait here, on both sides of a door, until everyone is out. */
const DOOR_FRONT_M = 0.95, DOOR_ASIDE_M = 1.05;
const INSIDE_M = 0.75;
/** One person after another passes a door. */
const DOOR_EVERY_S = 0.85;
/** Nobody starts for a door that closes sooner than this. */
const LAST_CALL_S = 1.2;
const OUT_M = 2;
const WHO_BOARDS = 0.8;

type Stage = "come" | "wait" | "door" | "enter" | "leave" | "end";
interface Rider { walker: Walker; place: number; spot: number; stage: Stage; route: [x: number, z: number][]; delay: number; call: string; door: Door | null; /** Ends of the platform that they have tried. */ tried: number }
interface Gate { door: Door; /** People who still want to get out. */ out: number; busy: number }
interface Visit { gates: Gate[]; left: number; place: number }

const isLeaving = ({ stage }: Rider): boolean => stage === "leave" || stage === "end";

/** People who wait at stops, get on, ride and get off. Invented, for looks only. They are borrowed from the people on the pavements. */
export function createRiders(places: readonly Place[], walkers: Walkers, limits: { tram: number; bus: number }, isTrackFree: (x: number, z: number) => boolean = () => true): Riders {
  const random = randomFrom("riders"), riders: Rider[] = [], visits = new Map<string, Visit>(), near = new Map<number, { comes: number }>();
  /** People inside vehicles. They have no figure of their own there; see `cabins.ts` for who sits at the windows. */
  const inside: Walker[] = [];
  const counts = { waiting: 0, boarded: 0, left: 0, inside: 0 };
  const wantedAt = places.map(({ kind, spots }) => Math.min(spots.length, Math.max(1, Math.round(limits[kind] * (0.5 + random() * 0.5)))));

  const hide = (walker: Walker): void => { walker.x = walker.z = 1e6; inside.push(walker); };
  const freeSpot = (place: number): number => {
    const taken = new Set(riders.flatMap((rider) => (rider.place === place && !isLeaving(rider) ? [rider.spot] : [])));
    return places[place].spots.findIndex((_, i) => !taken.has(i));
  };
  const settle = (rider: Rider): void => {
    const spot = places[rider.place].spots[rider.spot];
    Object.assign(rider.walker, spot);
    rider.stage = "wait";
    rider.route = [];
  };
  const toSpot = (rider: Rider): void => {
    const { x, z } = places[rider.place].spots[rider.spot];
    Object.assign(rider, { stage: "come", route: [[x, z]], door: null, call: "", delay: 0 });
  };
  /** Everyone who still has a way to go goes it. True when they have arrived. */
  const walk = ({ walker, route }: Rider, seconds: number): boolean => {
    let left = SPEED * seconds;
    while (route.length > 0 && left > 0) {
      const [x, z] = route[0], dx = x - walker.x, dz = z - walker.z, far = Math.hypot(dx, dz);
      if (far > 0.01) walker.turn = Math.atan2(dz, dx);
      if (far > left) { walker.x += (dx / far) * left; walker.z += (dz / far) * left; return false; }
      [walker.x, walker.z] = [x, z];
      left -= far;
      route.shift();
    }
    return route.length === 0;
  };

  const open = (call: Call): void => {
    const gates = call.doors.map((door): Gate => ({ door, out: 0, busy: 0 })), limit = limits[places[call.place].kind];
    for (let i = Math.round(limit * (0.25 + random() * 0.6)); i > 0; i--) gates[Math.floor(random() * gates.length)].out += 1;
    visits.set(call.key, { gates, left: call.left, place: call.place });
    for (const rider of riders) {
      if (rider.place !== call.place || (rider.stage !== "wait" && rider.stage !== "come") || random() > WHO_BOARDS) continue;
      const { x, z } = rider.walker, far = ({ door }: Gate): number => Math.hypot(door.x - x, door.z - z), { door } = gates.reduce((a, b) => (far(b) < far(a) ? b : a));
      // To the side of the door that they come from.
      const aside = (x - door.x) * -door.dz + (z - door.z) * door.dx > 0 ? DOOR_ASIDE_M : -DOOR_ASIDE_M;
      Object.assign(rider, { stage: "door", call: call.key, door, delay: random() * 1.2, route: [[door.x + door.dx * DOOR_FRONT_M - door.dz * aside, door.z + door.dz * DOOR_FRONT_M + door.dx * aside]] });
    }
  };
  const letOut = (gate: Gate, place: number, focus: { x: number; z: number }): void => {
    gate.out -= 1;
    if (!getOut(gate.door.cabin, random())) return;
    const walker = inside.pop() ?? walkers.borrowFar(focus.x, focus.z);
    if (!walker) return;
    const { x, z, dx, dz } = gate.door, aside = (random() - 0.5) * 0.8;
    Object.assign(walker, { x: x - dx * INSIDE_M, z: z - dz * INSIDE_M, turn: Math.atan2(dz, dx) });
    riders.push({ walker, place, spot: -1, stage: "leave", route: [[x + dx * 0.3, z + dz * 0.3], [x + dx * OUT_M - dz * aside, z + dz * OUT_M + dx * aside]], delay: 0, call: "", door: null, tried: 0 });
    gate.busy = DOOR_EVERY_S;
    counts.left += 1;
  };

  return {
    counts,
    step: (seconds, focus, calls) => {
      places.forEach((place, i) => {
        const far = Math.hypot(place.x - focus.x, place.z - focus.z), own = near.get(i);
        if (far > REACH_M * 1.15) { near.delete(i); return; }
        if (far > REACH_M && !own) return;
        const isNew = !own, { comes } = own ?? { comes: 0 }, now = { comes: comes - seconds };
        near.set(i, now);
        const count = riders.filter((rider) => rider.place === i && !isLeaving(rider)).length;
        for (let k = count; k < wantedAt[i] && (now.comes <= 0 || isNew); k++) {
          const spot = freeSpot(i);
          if (spot < 0) break;
          now.comes = COME_EVERY_S[0] + random() * (COME_EVERY_S[1] - COME_EVERY_S[0]);
          const { x, z } = place.spots[spot], isUnseen = isNew || far > UNSEEN_M, route: Rider["route"] = [[x, z]];
          let walker = isUnseen ? inside.pop() ?? walkers.borrowFar(focus.x, focus.z) : walkers.borrow(x, z, COME_FROM_M);
          if (!isUnseen && !walker) {
            // Onto a platform between two tracks people come from its ends.
            const end = place.ends.find(([ex, ez]) => isTrackFree(ex, ez) && (walker = walkers.borrow(ex, ez, END_FROM_M, true)));
            if (end) route.unshift([end[0], end[1]]);
          }
          if (!walker) break;
          const rider: Rider = { walker, place: i, spot, stage: "come", route, delay: 0, call: "", door: null, tried: 0 };
          riders.push(rider);
          if (isUnseen) settle(rider);
        }
      });

      const seen = new Set<string>();
      for (const call of calls) {
        if (!near.has(call.place)) continue;
        seen.add(call.key);
        const visit = visits.get(call.key);
        if (!visit) open(call);
        else visit.left = call.left;
      }
      for (const [key, visit] of visits) {
        if (!seen.has(key)) { visits.delete(key); continue; }
        for (const gate of visit.gates) {
          gate.busy -= seconds;
          if (gate.out > 0 && gate.busy <= 0) letOut(gate, visit.place, focus);
        }
      }

      for (let i = riders.length - 1; i >= 0; i--) {
        const rider = riders[i], { walker } = rider;
        if (!near.has(rider.place)) { riders.splice(i, 1); walkers.drop(walker); continue; }
        if (rider.delay > 0) { rider.delay -= seconds; continue; }
        const visit = visits.get(rider.call), { door } = rider;
        // The doors have closed, or the bus has left: back to where they stood.
        if (!visit && rider.stage === "door") toSpot(rider);
        if (!visit && rider.stage === "enter" && door) {
          const isOutside = (walker.x - door.x) * door.dx + (walker.z - door.z) * door.dz > 0.15;
          if (isOutside) toSpot(rider);
          else { getIn(door.cabin, random()); hide(walker); riders.splice(i, 1); counts.boarded += 1; continue; }
        }
        if (!walk(rider, seconds)) continue;
        if (rider.stage === "come") settle(rider);
        else if (rider.stage === "door" && visit && door) {
          walker.turn = Math.atan2(-door.dz, -door.dx);
          const gate = visit.gates.find((other) => other.door === door);
          if (!gate || gate.out > 0 || gate.busy > 0 || visit.left < LAST_CALL_S) continue;
          gate.busy = DOOR_EVERY_S;
          rider.stage = "enter";
          rider.route = [[door.x + door.dx * 0.35, door.z + door.dz * 0.35], [door.x - door.dx * INSIDE_M, door.z - door.dz * INSIDE_M]];
        } else if (rider.stage === "enter" && door) {
          getIn(door.cabin, random());
          hide(walker);
          riders.splice(i, 1);
          counts.boarded += 1;
        } else if (isLeaving(rider)) {
          // Beside most platforms the pavement is across the tracks: people go to the end of the platform and cross there.
          const { ends } = places[rider.place], isAtEnd = rider.stage === "end";
          if (isAtEnd && !isTrackFree(walker.x, walker.z)) continue;
          if (walkers.giveBack(walker, isAtEnd)) { riders.splice(i, 1); continue; }
          if (rider.tried < ends.length) {
            // The nearer end first, and then the other one.
            const [close, other] = [...ends].sort((a, b) => Math.hypot(a[0] - walker.x, a[1] - walker.z) - Math.hypot(b[0] - walker.x, b[1] - walker.z)), [x, z] = rider.tried === 0 ? close : other;
            Object.assign(rider, { stage: "end", tried: rider.tried + 1, route: [[x, z]] });
            continue;
          }
          // With no pavement in reach at all they wait here like the others.
          riders.splice(i, 1);
          const spot = freeSpot(rider.place);
          if (spot < 0) { walkers.drop(walker); continue; }
          const stays: Rider = { ...rider, spot, tried: 0 };
          toSpot(stays);
          riders.push(stays);
        }
      }
      // Whoever is too many inside goes back to the pavements.
      while (inside.length > limits.tram * 2) walkers.drop(inside.pop() as Walker);
      counts.waiting = riders.filter(({ stage }) => stage === "wait").length;
      counts.inside = inside.length;
    },
  };
}
