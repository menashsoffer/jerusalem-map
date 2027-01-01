import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import type { FlyPad } from "../ui/flyPad";
import type { Pose } from "./arc";
import { createGlide, type Air as Land } from "./glide";

export interface Flying {
  isOn(): boolean;
  start(pose: Pose): void;
  stop(): void;
  /** Moves the eye. Returns whether another picture is needed soon. */
  step(seconds: number): boolean;
  /** The place on the ground that the eye looks at, or one in the air before it. Shadows and traffic follow it. */
  readonly ahead: Vector3;
}

const LOOK_PER_PX = 0.0042;
/** So far ahead at least and at most the eye looks for the ground before it, and this many times its height. */
const AHEAD_LEAST_M = 40, AHEAD_MOST_M = 600, AHEAD_SHARE = 3;
/** Metres for one notch of a wheel, whose browsers say 100 or 120, and at most this much at once. */
const WHEEL_M = 0.12, WHEEL_MOST_M = 40;

/** Physical keys, so that they also work while the keyboard is set to Hebrew. */
const KEYS: Record<string, "forward" | "back" | "left" | "right" | "turnLeft" | "turnRight" | "up" | "down" | "fast"> = {
  KeyW: "forward", ArrowUp: "forward", KeyS: "back", ArrowDown: "back", KeyA: "left", KeyD: "right", ArrowLeft: "turnLeft", ArrowRight: "turnRight",
  KeyE: "up", Space: "up", PageUp: "up", KeyQ: "down", PageDown: "down", ShiftLeft: "fast", ShiftRight: "fast",
};

/** Flying over the roofs with keys, a joystick and dragging. How the eye moves is in `glide.ts`. */
export function createFlying(camera: PerspectiveCamera, canvas: HTMLElement, pad: FlyPad, land: Land, refresh: () => void): Flying {
  const held = new Set<string>(), ahead = new Vector3(), glide = createGlide(land);
  let isOn = false, flown = 0, drag: { id: number; x: number; y: number } | null = null;

  /** Somebody who writes, or whose keyboard is on a button, means that and not the flight. */
  const isTaken = (event: KeyboardEvent): boolean => event.target instanceof HTMLElement && event.target.matches(event.code === "Space" ? "input, textarea, select, button, a" : "input, textarea, select");
  addEventListener("keydown", (event) => {
    if (!isOn || isTaken(event) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === "Escape") { pad.exit(); return; }
    const key = KEYS[event.code];
    if (!key) return;
    if (key !== "fast") event.preventDefault();
    held.add(event.code);
    refresh();
  });
  addEventListener("keyup", (event) => {
    held.delete(event.code);
    // A Mac does not report keys that are let go while Command is down.
    if (event.key === "Meta") held.clear();
  });
  addEventListener("blur", () => { held.clear(); });
  canvas.addEventListener("contextmenu", (event) => { if (isOn) event.preventDefault(); });
  canvas.addEventListener("wheel", (event) => {
    if (!isOn) return;
    event.preventDefault();
    pad.addSteps(MathUtils.clamp(-event.deltaY * WHEEL_M * (event.deltaMode === 1 ? 30 : 1), -WHEEL_MOST_M, WHEEL_MOST_M));
    refresh();
  }, { passive: false });
  canvas.addEventListener("pointerdown", (event) => {
    if (isOn && !drag && event.button === 0) drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  addEventListener("pointermove", (event) => {
    if (!isOn || drag?.id !== event.pointerId) return;
    // The button was let go where the page could not see it.
    if (event.buttons === 0) { drag = null; return; }
    // The picture follows the finger, as when a photo is dragged.
    glide.look(-(event.clientX - drag.x) * LOOK_PER_PX, (event.clientY - drag.y) * LOOK_PER_PX);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    refresh();
  });
  const letGo = (event: PointerEvent): void => { if (drag?.id === event.pointerId) drag = null; };
  addEventListener("pointerup", letGo);
  addEventListener("pointercancel", letGo);

  const isHeld = (name: string): number => Number([...held].some((code) => KEYS[code] === name));
  const aim = (): void => {
    const { x, y, z, yaw, pitch } = glide.eye, flat = Math.cos(pitch), toX = Math.cos(yaw) * flat, toY = Math.sin(pitch), toZ = Math.sin(yaw) * flat, above = y - land.groundAt(x, z);
    camera.position.set(x, y, z);
    camera.lookAt(x + toX, y + toY, z + toZ);
    const most = MathUtils.clamp(above * AHEAD_SHARE, AHEAD_LEAST_M, AHEAD_MOST_M);
    let away = 6;
    while (away < most && y + toY * away > land.groundAt(x + toX * away, z + toZ * away) + 3) away += Math.max(2, away * 0.06);
    ahead.set(x + toX * away, y + toY * away, z + toZ * away);
    pad.flown(above, flown);
  };

  return {
    ahead,
    isOn: () => isOn,
    start: (pose) => {
      isOn = true;
      flown = 0;
      drag = null;
      held.clear();
      glide.start(pose);
      aim();
    },
    stop: () => {
      isOn = false;
      drag = null;
      held.clear();
    },
    step: (seconds) => {
      const stick = pad.stick(), steps = pad.takeSteps(), { x, z } = glide.eye;
      if (steps !== 0) glide.rise(steps);
      const isMoving = glide.step({
        forward: MathUtils.clamp(isHeld("forward") - isHeld("back") + stick.forward, -1, 1), right: MathUtils.clamp(isHeld("right") - isHeld("left") + stick.right, -1, 1),
        up: MathUtils.clamp(isHeld("up") - isHeld("down") + pad.lift(), -1, 1), turn: isHeld("turnRight") - isHeld("turnLeft"), isFast: isHeld("fast") === 1 || stick.isRunning,
      }, seconds);
      flown += Math.hypot(glide.eye.x - x, glide.eye.z - z);
      aim();
      return isMoving;
    },
  };
}
