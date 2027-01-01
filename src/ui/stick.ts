import { el } from "./dom";

export interface Stick { forward: number; right: number; isRunning: boolean }
export interface Joystick {
  node: HTMLElement;
  /** Where it is pushed, from -1 to 1. */
  read(): Stick;
  letGo(): void;
}

const STICK_PX = 46;
/** Pushed to the rim, the joystick runs. */
const RUN_FROM = 0.9;

/** A round joystick for one thumb. Walking and flying each have one, and it feels the same. */
export function createJoystick(ariaLabel: string): Joystick {
  let push = { x: 0, y: 0 }, pointer: number | null = null, middle = { x: 0, y: 0 };
  const knob = el("i"), node = el("div", { className: "stick", ariaLabel }, knob);
  const setPush = (x: number, y: number): void => {
    const length = Math.max(1, Math.hypot(x, y) / STICK_PX);
    push = { x: x / length / STICK_PX, y: y / length / STICK_PX };
    knob.style.transform = `translate(${push.x * STICK_PX}px, ${push.y * STICK_PX}px)`;
    node.classList.toggle("running", Math.hypot(push.x, push.y) > RUN_FROM);
  };
  const follow = (event: PointerEvent): void => {
    if (event.pointerId !== pointer) return;
    setPush(event.clientX - middle.x, event.clientY - middle.y);
  };
  const letGo = (): void => {
    pointer = null;
    setPush(0, 0);
  };
  const end = (event: PointerEvent): void => { if (event.pointerId === pointer) letGo(); };
  node.addEventListener("pointerdown", (event) => {
    if (pointer !== null) return;
    // Measured once: the joystick moves up when a building card opens, while the thumb stays where it is.
    const box = node.getBoundingClientRect();
    middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    pointer = event.pointerId;
    node.setPointerCapture(event.pointerId);
    follow(event);
  });
  node.addEventListener("pointermove", follow);
  node.addEventListener("pointerup", end);
  node.addEventListener("pointercancel", end);
  node.addEventListener("contextmenu", (event) => { event.preventDefault(); });
  return { node, letGo, read: () => ({ forward: -push.y, right: push.x, isRunning: Math.hypot(push.x, push.y) > RUN_FROM }) };
}
