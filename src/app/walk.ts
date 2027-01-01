import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import type { WalkPad } from "../ui/walkPad";

export interface Walk {
  isOn(): boolean;
  /** Stands at a place and looks along `yaw`: 0 is east, a quarter turn more is south. */
  start(x: number, z: number, yaw: number, pitch?: number): void;
  stop(): void;
  /** Moves the eye. Returns whether another picture is needed soon. */
  step(seconds: number): boolean;
  /** A place some way ahead at eye level. Shadows and traffic follow it. */
  readonly ahead: Vector3;
}

interface Place {
  groundAt(x: number, z: number): number;
  isWall(x: number, z: number): boolean;
}

const EYE_M = 1.85;
const WALK_SPEED = 2.4;
const RUN_SPEED = 7.5;
const TURN_SPEED = 1.7;
const LOOK_PER_PX = 0.0046;
const PITCH_MAX = MathUtils.degToRad(62);
const AHEAD_M = 26;
/** No step is longer than this, so nobody jumps through a wall. */
const STEP_M = 0.35;
/** How fast the speed follows the keys, and the eye the ground. */
const EASE = 9;

/** Physical keys, so that they also work while the keyboard is set to Hebrew. */
const KEYS: Record<string, "forward" | "back" | "left" | "right" | "turnLeft" | "turnRight" | "run"> = {
  KeyW: "forward", ArrowUp: "forward", KeyS: "back", ArrowDown: "back", KeyA: "left", KeyD: "right", ArrowLeft: "turnLeft", ArrowRight: "turnRight", ShiftLeft: "run", ShiftRight: "run",
};

/** Walking through the streets at eye level, with keys, a joystick and dragging. */
export function createWalk(camera: PerspectiveCamera, canvas: HTMLElement, pad: WalkPad, place: Place, refresh: () => void): Walk {
  const held = new Set<string>(), ahead = new Vector3();
  let isOn = false, x = 0, z = 0, y = 0, yaw = 0, pitch = 0, speedX = 0, speedZ = 0, walked = 0;
  let drag: { id: number; x: number; y: number } | null = null;

  const isTyping = (target: EventTarget | null): boolean => target instanceof HTMLElement && target.matches("input, textarea, select");
  addEventListener("keydown", (event) => {
    if (!isOn || isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === "Escape") { pad.exit(); return; }
    const key = KEYS[event.code];
    if (!key) return;
    if (key !== "run") event.preventDefault();
    held.add(event.code);
    refresh();
  });
  addEventListener("keyup", (event) => {
    held.delete(event.code);
    // A Mac does not report keys that are let go while Command is down.
    if (event.key === "Meta") held.clear();
  });
  // While walking, neither the menu of the browser nor its zoom gets in the way.
  canvas.addEventListener("contextmenu", (event) => { if (isOn) event.preventDefault(); });
  canvas.addEventListener("wheel", (event) => { if (isOn) event.preventDefault(); }, { passive: false });
  addEventListener("blur", () => { held.clear(); });

  canvas.addEventListener("pointerdown", (event) => {
    if (isOn && !drag && event.button === 0) drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  addEventListener("pointermove", (event) => {
    if (!isOn || drag?.id !== event.pointerId) return;
    // The button was let go where the page could not see it.
    if (event.buttons === 0) { drag = null; return; }
    // The picture follows the finger, as when a photo is dragged.
    yaw -= (event.clientX - drag.x) * LOOK_PER_PX;
    pitch = MathUtils.clamp(pitch + (event.clientY - drag.y) * LOOK_PER_PX, -PITCH_MAX, PITCH_MAX);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    refresh();
  });
  const letGo = (event: PointerEvent): void => { if (drag?.id === event.pointerId) drag = null; };
  addEventListener("pointerup", letGo);
  addEventListener("pointercancel", letGo);

  const isHeld = (name: string): number => Number([...held].some((code) => KEYS[code] === name));
  const aim = (): void => {
    camera.position.set(x, y, z);
    ahead.set(x + Math.cos(yaw) * AHEAD_M, y, z + Math.sin(yaw) * AHEAD_M);
    camera.lookAt(x + Math.cos(yaw) * Math.cos(pitch), y + Math.sin(pitch), z + Math.sin(yaw) * Math.cos(pitch));
  };
  const move = (dx: number, dz: number): void => {
    const isStuck = place.isWall(x, z);
    // Along a wall one slides instead of stopping.
    for (const [px, pz] of [[x + dx, z + dz], [x + dx, z], [x, z + dz]]) {
      if (!isStuck && place.isWall(px, pz)) continue;
      walked += Math.hypot(px - x, pz - z);
      [x, z] = [px, pz];
      return;
    }
  };

  return {
    ahead,
    isOn: () => isOn,
    start: (toX, toZ, toYaw, toPitch = 0) => {
      [isOn, x, z, yaw, pitch, speedX, speedZ, walked, drag] = [true, toX, toZ, toYaw, MathUtils.clamp(toPitch, -PITCH_MAX, PITCH_MAX), 0, 0, 0, null];
      held.clear();
      y = place.groundAt(x, z) + EYE_M;
      aim();
    },
    stop: () => {
      isOn = false;
      drag = null;
      held.clear();
    },
    step: (seconds) => {
      const stick = pad.stick();
      yaw += (isHeld("turnRight") - isHeld("turnLeft")) * TURN_SPEED * seconds;
      let forward = isHeld("forward") - isHeld("back") + stick.forward, right = isHeld("right") - isHeld("left") + stick.right;
      const push = Math.hypot(forward, right), speed = isHeld("run") || stick.isRunning ? RUN_SPEED : WALK_SPEED;
      if (push > 1) [forward, right] = [forward / push, right / push];
      const wantX = (Math.cos(yaw) * forward - Math.sin(yaw) * right) * speed, wantZ = (Math.sin(yaw) * forward + Math.cos(yaw) * right) * speed, share = Math.min(1, seconds * EASE);
      speedX += (wantX - speedX) * share;
      speedZ += (wantZ - speedZ) * share;
      const steps = Math.ceil((Math.hypot(speedX, speedZ) * seconds) / STEP_M);
      for (let i = 0; i < steps; i++) move((speedX * seconds) / steps, (speedZ * seconds) / steps);
      const level = place.groundAt(x, z) + EYE_M;
      y += (level - y) * share;
      aim();
      pad.walked(walked);
      return held.size > 0 || push > 0 || Math.hypot(speedX, speedZ) > 0.02 || Math.abs(level - y) > 0.01;
    },
  };
}
