// The eye that rides behind a bus. Metres and radians: `turn` and `yaw` run from east to south, `pitch` above 0 looks up.
// Instinct wrote the road behind the bus for this map, after an idea of Living Boston (app.ts, function ride, MIT,
// Copyright (c) 2026 Living Boston contributors). There the eye hangs 240 m above the vehicle. Here it stays on the road
// that the vehicle has just driven, so that it follows a bend instead of cutting through the houses.
import type { Pose } from "./arc";

export interface Moving { x: number; y: number; z: number; turn: number }
export interface Ride {
  /** Where the eye rides now. */
  readonly eye: Readonly<Pose>;
  /** null: nobody knows where the vehicle is right now. "leap": it is suddenly somewhere else, and `eye` already waits behind it there. "over": it has been missing for too long. */
  step(vehicle: Moving | null, seconds: number): "on" | "leap" | "over";
}

/** Where the eye rides: metres behind the vehicle and above it, and how far it looks down at least. */
const BEHIND_M = 20, ABOVE_M = 10, PITCH = -0.21;
/** Never nearer than this, also where a house stands right behind the vehicle. */
const NEAREST_M = 8;
const OVER_ROOF_M = 2;
/** Seconds in which the eye makes up most of what is missing. */
const FOLLOW_S = 0.3, TURN_S = 0.45, LEVEL_S = 0.5;
/** Radians a second. Some buses turn on the spot at a terminus. */
const FASTEST_TURN = 1.25;
const PATIENCE_S = 3;
/** No bus drives this fast, in m/s. A step beyond it, with some room for a small correction, is a leap. */
const FASTEST = 45, LEAP_M = 5, LEAP_MAX_M = 30;
/** Looks at a place this far in front of the middle of the vehicle. On a phone held upright the street is only 20 degrees wide. */
const AHEAD_M = 2;
/** The middle of the vehicle is never farther below the middle of the picture. */
const BELOW = 0.2;
/** A vehicle that turned back drives under the eye. This near to it, the eye goes round to its new back. */
const TURNED_BACK_M = 9;
/** A vehicle that has not moved this far has not moved. */
const MOVE_M = 0.3;
const wrap = (by: number): number => Math.atan2(Math.sin(by), Math.cos(by));

export function createRide(start: Moving, groundAt: (x: number, z: number) => number, roofAt: (x: number, z: number) => number | null): Ride {
  /** The road that the vehicle has just driven, the newest place last. */
  let trail: Moving[] = [], missing = 0;
  const eye: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: PITCH };
  const goalBehind = (vehicle: Moving): { x: number; y: number; z: number; isDriven: boolean } => {
    let left = BEHIND_M, { x, z } = vehicle;
    for (let i = trail.length - 1; i >= 0 && left > 0; i--) {
      const before = trail[i], length = Math.hypot(before.x - x, before.z - z);
      if (length === 0) continue;
      const share = Math.min(1, left / length);
      x += (before.x - x) * share;
      z += (before.z - z) * share;
      left -= length * share;
    }
    const isDriven = left <= 0;
    // Not driven far enough yet: straight back from there, up to the first house.
    const from = trail[0] ?? vehicle, level = vehicle.y + ABOVE_M - OVER_ROOF_M;
    for (; left > 0; left -= 1) {
      const nextX = x - Math.cos(from.turn) * Math.min(1, left), nextZ = z - Math.sin(from.turn) * Math.min(1, left);
      if (BEHIND_M - left >= NEAREST_M && (roofAt(nextX, nextZ) ?? -Infinity) > level) break;
      [x, z] = [nextX, nextZ];
    }
    return { x, y: Math.max(groundAt(x, z) + ABOVE_M, (roofAt(x, z) ?? -Infinity) + OVER_ROOF_M), z, isDriven };
  };
  const begin = (vehicle: Moving): void => {
    trail = [{ ...vehicle }];
    missing = 0;
    const { x, y, z } = goalBehind(vehicle);
    Object.assign(eye, { x, y, z, yaw: vehicle.turn, pitch: PITCH });
  };
  begin(start);
  return {
    eye,
    step: (vehicle, seconds) => {
      if (!vehicle) {
        missing += seconds;
        return missing > PATIENCE_S ? "over" : "on";
      }
      const last = trail[trail.length - 1], moved = Math.hypot(vehicle.x - last.x, vehicle.z - last.z);
      const goal = goalBehind(vehicle), isBack = goal.isDriven && Math.hypot(vehicle.x - goal.x, vehicle.z - goal.z) < TURNED_BACK_M;
      if (isBack || moved > Math.min(LEAP_MAX_M, FASTEST * (seconds + missing) + LEAP_M)) {
        begin(vehicle);
        return "leap";
      }
      missing = 0;
      const near = 1 - Math.exp(-seconds / FOLLOW_S);
      if (moved > MOVE_M) {
        trail.push({ ...vehicle });
        // Of the road farther back than the eye one place is enough.
        let length = 0, i = trail.length - 1;
        for (; i > 0 && length < BEHIND_M * 1.5; i--) length += Math.hypot(trail[i].x - trail[i - 1].x, trail[i].z - trail[i - 1].z);
        trail.splice(0, i);
      }
      eye.x += (goal.x - eye.x) * near;
      eye.z += (goal.z - eye.z) * near;
      eye.y += (goal.y - eye.y) * (1 - Math.exp(-seconds / LEVEL_S));
      // Toward the bus and not along its street, or a slow bus would leave the picture after a corner.
      const most = FASTEST_TURN * seconds, toward = Math.atan2(vehicle.z + Math.sin(vehicle.turn) * AHEAD_M - eye.z, vehicle.x + Math.cos(vehicle.turn) * AHEAD_M - eye.x);
      eye.yaw = wrap(eye.yaw + Math.max(-most, Math.min(most, wrap(toward - eye.yaw) * (1 - Math.exp(-seconds / TURN_S)))));
      const down = Math.atan2(eye.y - vehicle.y - 1.5, Math.hypot(vehicle.x - eye.x, vehicle.z - eye.z)) - BELOW;
      eye.pitch += (Math.max(-0.9, Math.min(PITCH, -down)) - eye.pitch) * (1 - Math.exp(-seconds / LEVEL_S));
      return "on";
    },
  };
}
