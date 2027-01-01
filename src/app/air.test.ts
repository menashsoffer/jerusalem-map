import { PerspectiveCamera } from "three";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { FlyPad } from "../ui/flyPad";
import { createFlying, type Flying } from "./air";

const push = { forward: 0, right: 0, isRunning: false };
let lift = 0, steps = 0, left = 0, shown = 0;
const pad: FlyPad = {
  show: () => {}, stick: () => push, lift: () => lift, takeSteps: () => { const taken = steps; steps = 0; return taken; }, addSteps: (metres) => { steps += metres; },
  flown: (above) => { shown = above; }, exit: () => { left++; },
};
class Node extends EventTarget { constructor(readonly name: string) { super(); } matches(names: string): boolean { return names.split(", ").includes(this.name); } }
let page: EventTarget, canvas: EventTarget, camera: PerspectiveCamera, flying: Flying;
const key = (type: "keydown" | "keyup", code: string, target?: Node): Event => {
  const event = Object.assign(new Event(type, { cancelable: true }), { code, key: code });
  if (target) Object.defineProperty(event, "target", { value: target });
  page.dispatchEvent(event);
  return event;
};
const pass = (seconds: number): void => { for (let i = 0; i < seconds * 30; i++) flying.step(1 / 30); };

beforeEach(() => {
  [page, canvas] = [new EventTarget(), new EventTarget()];
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  vi.stubGlobal("HTMLElement", Node);
  Object.assign(push, { forward: 0, right: 0, isRunning: false });
  lift = steps = left = 0;
  camera = new PerspectiveCamera();
  flying = createFlying(camera, canvas as unknown as HTMLElement, pad, { groundAt: () => 700, roofAt: () => null, inside: (x, z) => ({ x, z }) }, () => {});
  flying.start({ x: 0, y: 800, z: 0, yaw: -Math.PI / 2, pitch: -0.5 });
});
afterEach(() => { vi.unstubAllGlobals(); });

test("flies north with the W key and rests after it, and looks at the ground before it", () => {
  key("keydown", "KeyW");
  pass(2);
  expect(camera.position.z).toBeLessThan(-30);
  expect(camera.position.y).toBeCloseTo(800, 0);
  key("keyup", "KeyW");
  pass(2);
  expect(flying.step(1 / 30)).toBe(false);
  expect(flying.ahead.y).toBeGreaterThan(690);
  expect(flying.ahead.y).toBeLessThan(704);
  expect(flying.ahead.z).toBeLessThan(camera.position.z - 150);
});

test("goes up and down with the keys, with the buttons and with the wheel, and tells the height", () => {
  key("keydown", "Space");
  pass(1);
  key("keyup", "Space");
  pass(1);
  expect(shown).toBeGreaterThan(125);
  lift = -1;
  pass(1);
  lift = 0;
  pass(1);
  expect(shown).toBeCloseTo(100, -1);
  const wheel = Object.assign(new Event("wheel", { cancelable: true }), { deltaY: -100, deltaMode: 0 });
  canvas.dispatchEvent(wheel);
  expect(wheel.defaultPrevented).toBe(true);
  const before = shown;
  pass(2);
  expect(shown - before).toBeCloseTo(12, 0);
});

test("leaves the keys to a field that somebody writes in, and the space bar to a button", () => {
  expect(key("keydown", "KeyW", new Node("input")).defaultPrevented).toBe(false);
  expect(key("keydown", "Space", new Node("button")).defaultPrevented).toBe(false);
  expect(flying.step(1 / 30)).toBe(false);
  expect(key("keydown", "KeyW", new Node("button")).defaultPrevented).toBe(true);
  expect(flying.step(1 / 30)).toBe(true);
});

test("Escape goes back to the map, and after the flight no key does anything", () => {
  key("keydown", "Escape");
  expect(left).toBe(1);
  flying.stop();
  key("keydown", "Escape");
  key("keydown", "KeyW");
  expect(left).toBe(1);
  expect(flying.isOn()).toBe(false);
});
