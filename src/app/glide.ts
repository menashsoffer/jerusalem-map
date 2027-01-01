// How the eye flies over the city, written by Grok for this map. Metres and radians: x = east, z = south, y = level above the sea.
// yaw 0 looks east, a quarter turn more looks south. pitch above 0 looks up.
import type { Pose } from "./arc";

/** What keys and fingers ask for, each from -1 to 1. */
export interface Push { forward: number; right: number; up: number; turn: number; isFast: boolean }
export interface Air {
  groundAt(x: number, z: number): number;
  /** Level of the highest thing that stands here, or null where there is nothing. */
  roofAt(x: number, z: number): number | null;
  /** The nearest place that is still on the map. */
  inside(x: number, z: number): { x: number; z: number };
}
export interface Glide {
  readonly eye: Readonly<Pose>;
  start(eye: Pose): void;
  /** Dragging: turns the look at once, by this much. */
  look(yaw: number, pitch: number): void;
  /** Goes this much higher or lower, smoothly. */
  rise(metres: number): void;
  /** Moves on. Returns false when nothing moves any more, so that the page can stop drawing. */
  step(push: Push, seconds: number): boolean;
}

export const MIN_ABOVE_M = 12, MAX_ABOVE_M = 600;
/** Over the outline of a roof. The ridge of tiles reaches up to 4.5 m above it. */
const ROOF_CLEAR = 9, ENTER_CLEAR = ROOF_CLEAR - 0.9;
/** A step in the ground, such as the edge of the Temple Mount, lifts the eye softly. Nearer than this it never comes. */
const LEAST_ABOVE = 8;
const PITCH_MAX = (15 * Math.PI) / 180, PITCH_MIN = (-80 * Math.PI) / 180;
const TURN_RATE = 1.35, CLIMB_RATE = 32, MAX_RISE = 55, MAX_SINK = 40;
/** How fast the speed follows the hand, the climb its goal, and the speed of the climb its own. */
const EASE_MOVE = 8, EASE_LIFT = 4.2, EASE_CLIMB = 14;
const REST_SPEED = 0.05, REST_RISE = 0.08;
const MAX_STEP = 0.1, SUBSTEP = 1 / 120;
/** Roofs are looked for along the coming seconds and to both sides of the way. */
const LOOK_SECONDS = 4.6, LOOK_LEAST_M = 30, SIDES_M = [0, 10, -10] as const;
/** Near the eye in steps that no tower slips through, farther away in wider ones. */
const NEAR_SAMPLES = 12, NEAR_STEP_M = 2.5, FAR_SAMPLES = 14;
/** What once stopped the eye is remembered this long. */
const STOPPED_S = 1;

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const ease = (rate: number, seconds: number): number => 1 - Math.exp(-rate * seconds);
/** The speed grows with the height above the ground: about 14 m/s near the roofs, about 56 m/s at 300 m. */
const cruiseAt = (above: number): number => 13.6 + clamp((above - MIN_ABOVE_M) / (300 - MIN_ABOVE_M), 0, 1) * (56 - 13.6);

export const createGlide = (air: Air): Glide => {
  const eye: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  let speedX = 0, speedZ = 0, climb = 0, wantedAbove = 60, stoppedBy = -Infinity, stoppedFor = 0;
  const roofAt = (x: number, z: number): number => air.roofAt(x, z) ?? -Infinity;

  /** The level that is safe over everything along the coming way. */
  const roofFloor = (dirX: number, dirZ: number, reach: number): number => {
    let floor = -Infinity;
    const near = NEAR_SAMPLES * NEAR_STEP_M;
    for (let i = 0; i <= NEAR_SAMPLES + FAR_SAMPLES; i++) {
      const away = i <= NEAR_SAMPLES ? i * NEAR_STEP_M : near + ((reach - near) * (i - NEAR_SAMPLES)) / FAR_SAMPLES;
      if (away > reach) break;
      const x = eye.x + dirX * away, z = eye.z + dirZ * away;
      for (const side of SIDES_M) floor = Math.max(floor, roofAt(x - dirZ * side, z + dirX * side) + ROOF_CLEAR);
    }
    return floor;
  };

  return {
    eye,
    start: (next) => {
      Object.assign(eye, { x: next.x, y: next.y, z: next.z, yaw: next.yaw, pitch: clamp(next.pitch, PITCH_MIN, PITCH_MAX) });
      speedX = speedZ = climb = stoppedFor = 0;
      wantedAbove = clamp(next.y - air.groundAt(next.x, next.z), MIN_ABOVE_M, MAX_ABOVE_M);
    },
    look: (yaw, pitch) => {
      eye.yaw += yaw;
      eye.pitch = clamp(eye.pitch + pitch, PITCH_MIN, PITCH_MAX);
    },
    rise: (metres) => {
      const above = eye.y - air.groundAt(eye.x, eye.z);
      // Over a high roof the eye is higher than it was asked to be. From there a press goes on upwards at once.
      wantedAbove = clamp((metres > 0 ? Math.max(wantedAbove, above) : wantedAbove) + metres, MIN_ABOVE_M, MAX_ABOVE_M);
    },
    step: (push, seconds) => {
      const dt = clamp(seconds, 0, MAX_STEP), length = Math.max(1, Math.hypot(push.forward, push.right)), forward = push.forward / length, right = push.right / length;
      const isPushed = forward !== 0 || right !== 0 || push.up !== 0 || push.turn !== 0;
      if (dt === 0) return isPushed || Math.hypot(speedX, speedZ) > REST_SPEED;
      const above = eye.y - air.groundAt(eye.x, eye.z), cruise = cruiseAt(above) * (push.isFast ? 2 : 1);
      if (push.up > 0) wantedAbove = Math.max(wantedAbove, Math.min(above, MAX_ABOVE_M));
      // Where the hand leads, or where the eye still drifts. An eye that rests over a street stays there, also beside a tower.
      const wayX = Math.cos(eye.yaw) * forward - Math.sin(eye.yaw) * right, wayZ = Math.sin(eye.yaw) * forward + Math.cos(eye.yaw) * right, way = Math.hypot(wayX, wayZ), moving = Math.hypot(speedX, speedZ);
      const [dirX, dirZ, reach] = way > 0.02 ? [wayX / way, wayZ / way, Math.max(LOOK_LEAST_M, Math.max(moving, cruise * way) * LOOK_SECONDS)] : moving > 0.4 ? [speedX / moving, speedZ / moving, moving] : [0, 0, 0];
      stoppedFor = way > 0.02 ? Math.max(0, stoppedFor - dt) : 0;
      const floor = roofFloor(dirX, dirZ, reach), parts = Math.max(1, Math.ceil(dt / SUBSTEP)), h = dt / parts;
      let goal = eye.y;
      for (let i = 0; i < parts; i++) {
        eye.yaw += push.turn * TURN_RATE * h;
        const cos = Math.cos(eye.yaw), sin = Math.sin(eye.yaw), share = ease(EASE_MOVE, h);
        speedX += ((cos * forward - sin * right) * cruise - speedX) * share;
        speedZ += ((sin * forward + cos * right) * cruise - speedZ) * share;
        const kept = air.inside(eye.x + speedX * h, eye.z + speedZ * h);
        // A wall that is still higher than the eye: wait in front of it until the eye has risen.
        const wall = roofAt(kept.x, kept.z);
        if (wall + ENTER_CLEAR > eye.y && wall > roofAt(eye.x, eye.z)) {
          speedX = speedZ = 0;
          stoppedBy = Math.max(wall, stoppedFor > 0 ? stoppedBy : -Infinity);
          stoppedFor = STOPPED_S;
        } else {
          if (kept.x !== eye.x + speedX * h) speedX = 0;
          if (kept.z !== eye.z + speedZ * h) speedZ = 0;
          eye.x = kept.x;
          eye.z = kept.z;
        }
        const ground = air.groundAt(eye.x, eye.z), roof = roofAt(eye.x, eye.z);
        wantedAbove = clamp(wantedAbove + push.up * CLIMB_RATE * h, MIN_ABOVE_M, MAX_ABOVE_M);
        goal = Math.min(ground + MAX_ABOVE_M, Math.max(ground + wantedAbove, floor, roof + ROOF_CLEAR, stoppedFor > 0 ? stoppedBy + ROOF_CLEAR : -Infinity));
        climb += (clamp((goal - eye.y) * EASE_LIFT, -MAX_SINK, MAX_RISE) - climb) * ease(EASE_CLIMB, h);
        // `floor` is as old as the picture. Over a roof that came since, the eye does not go on sinking.
        if (climb < 0 && eye.y + climb * h < roof + ENTER_CLEAR) climb = 0;
        eye.y = clamp(eye.y + climb * h, ground + LEAST_ABOVE, ground + MAX_ABOVE_M);
      }
      return isPushed || Math.hypot(speedX, speedZ) > REST_SPEED || Math.abs(goal - eye.y) > REST_RISE;
    },
  };
};
