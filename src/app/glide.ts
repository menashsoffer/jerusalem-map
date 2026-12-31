// Metres and radians. x = east, z = south, y = level above the sea. yaw 0 looks east, a quarter turn more looks south. pitch above 0 looks up.
export interface Eye { x: number; y: number; z: number; yaw: number; pitch: number }
/** What keys and fingers ask for, each from -1 to 1. */
export interface Push { forward: number; right: number; up: number; turn: number; isFast: boolean }
export interface Air {
  groundAt(x: number, z: number): number;
  /** Level of the roof here, or null where no building stands. Costs little, but not nothing: at most 40 calls in a step. */
  roofAt(x: number, z: number): number | null;
  /** The nearest place that is still on the map. */
  inside(x: number, z: number): { x: number; z: number };
}
export interface Glide {
  readonly eye: Eye;
  start(eye: Eye): void;
  /** Dragging: turns the look at once. */
  look(yaw: number, pitch: number): void;
  /** Moves on. Returns false when nothing moves any more, so that the page can stop drawing. */
  step(push: Push, seconds: number): boolean;
}

const MIN_ABOVE = 12, MAX_ABOVE = 600, ROOF_CLEAR = 5.4;
const TURN_RATE = 1.35, CLIMB_RATE = 32, MAX_RISE = 55;
const EASE_MOVE = 8, EASE_LIFT = 4.2, REST_SPEED = 0.05, REST_RISE = 0.08;
const MAX_STEP = 0.1, SUBSTEP = 1 / 120, LOOK_SECONDS = 4.6, LOOK_SAMPLES = 8, SIDE_M = 10;

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const ease = (rate: number, seconds: number): number => 1 - Math.exp(-rate * seconds);
/** Cruise speed grows with height above the ground: about 14 m/s near the roofs, about 56 m/s at 300 m. */
const cruiseAt = (above: number): number => 13.6 + clamp((above - MIN_ABOVE) / (300 - MIN_ABOVE), 0, 1) * (56 - 13.6);

export const createGlide = (air: Air): Glide => {
  const eye: Eye = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  let speedX = 0, speedZ = 0, wantedAbove = 60;

  const start = (next: Eye): void => {
    eye.x = next.x; eye.y = next.y; eye.z = next.z; eye.yaw = next.yaw; eye.pitch = next.pitch;
    speedX = 0; speedZ = 0;
    wantedAbove = clamp(next.y - air.groundAt(next.x, next.z), MIN_ABOVE, MAX_ABOVE);
  };
  const look = (yaw: number, pitch: number): void => { eye.yaw = yaw; eye.pitch = pitch; };

  /** Highest roof clearance along the coming path, sampled ahead so a climb can start before a tower. */
  const roofFloor = (x: number, z: number, dirX: number, dirZ: number, reach: number): number => {
    let floor = -Infinity;
    const length = Math.hypot(dirX, dirZ) || 1, ux = dirX / length, uz = dirZ / length;
    for (let i = 0; i <= LOOK_SAMPLES; i++) {
      const dist = (reach * i) / LOOK_SAMPLES, px = x + ux * dist, pz = z + uz * dist;
      for (const side of [0, SIDE_M, -SIDE_M]) {
        const roof = air.roofAt(px - uz * side, pz + ux * side);
        if (roof !== null) floor = Math.max(floor, roof + ROOF_CLEAR);
      }
    }
    return floor;
  };

  const step = (push: Push, seconds: number): boolean => {
    const dt = clamp(seconds, 0, MAX_STEP);
    if (dt === 0) return Math.hypot(speedX, speedZ) > REST_SPEED;
    const groundNow = air.groundAt(eye.x, eye.z), aboveNow = eye.y - groundNow;
    const cruise = cruiseAt(aboveNow) * (push.isFast ? 2 : 1);
    const moving = Math.hypot(speedX, speedZ), reach = Math.max(48, Math.max(moving, cruise) * LOOK_SECONDS);
    const dirX = moving > 0.4 ? speedX : Math.cos(eye.yaw), dirZ = moving > 0.4 ? speedZ : Math.sin(eye.yaw);
    const floor = roofFloor(eye.x, eye.z, dirX, dirZ, reach);
    const parts = Math.max(1, Math.ceil(dt / SUBSTEP)), h = dt / parts;
    let targetY = eye.y;
    for (let i = 0; i < parts; i++) {
      eye.yaw += push.turn * TURN_RATE * h;
      let forward = push.forward, right = push.right;
      const mag = Math.hypot(forward, right);
      if (mag > 1) { forward /= mag; right /= mag; }
      const cy = Math.cos(eye.yaw), sy = Math.sin(eye.yaw);
      const wantX = (cy * forward - sy * right) * cruise, wantZ = (sy * forward + cy * right) * cruise;
      const share = ease(EASE_MOVE, h);
      speedX += (wantX - speedX) * share; speedZ += (wantZ - speedZ) * share;
      eye.x += speedX * h; eye.z += speedZ * h;
      const kept = air.inside(eye.x, eye.z);
      if (kept.x !== eye.x) speedX = 0;
      if (kept.z !== eye.z) speedZ = 0;
      eye.x = kept.x; eye.z = kept.z;
      const ground = air.groundAt(eye.x, eye.z);
      wantedAbove = clamp(wantedAbove + push.up * CLIMB_RATE * h, MIN_ABOVE, MAX_ABOVE);
      targetY = Math.min(ground + MAX_ABOVE, Math.max(ground + wantedAbove, ground + MIN_ABOVE, floor));
      // Climb at a capped rate when a roof is already under the eye, otherwise ease toward the chosen height.
      if (eye.y < floor) eye.y = Math.min(floor, eye.y + MAX_RISE * h);
      else {
        const lifted = eye.y + (targetY - eye.y) * ease(EASE_LIFT, h);
        eye.y += clamp(lifted - eye.y, -MAX_RISE * h, MAX_RISE * h);
      }
    }
    const roofHere = air.roofAt(eye.x, eye.z);
    if (roofHere !== null && eye.y < roofHere + ROOF_CLEAR) eye.y = Math.min(roofHere + ROOF_CLEAR, eye.y + MAX_RISE * dt);
    const ground = air.groundAt(eye.x, eye.z);
    eye.y = clamp(eye.y, ground + MIN_ABOVE, ground + MAX_ABOVE);
    const stillHigh = Math.abs(eye.y - targetY) > REST_RISE;
    return Math.hypot(speedX, speedZ) > REST_SPEED || stillHigh || push.forward !== 0 || push.right !== 0 || push.up !== 0 || push.turn !== 0;
  };

  return { eye, start, look, step };
};
