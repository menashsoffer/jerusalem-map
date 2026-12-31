import { PerspectiveCamera } from "three";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { WalkPad } from "../ui/walkPad";
import { createWalk, type Walk } from "./walk";

/** A long wall runs north to south at x = 5. */
const isWall = (x: number): boolean => x > 5;
const push = { forward: 0, right: 0, isRunning: false };
const pad: WalkPad = { show: () => {}, stick: () => push, walked: () => {}, exit: () => {} };
let page: EventTarget, camera: PerspectiveCamera, walk: Walk;

const key = (type: "keydown" | "keyup", code: string, typed: string): void => {
  page.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, key: typed }));
};
const pass = (seconds: number): void => { for (let i = 0; i < seconds * 30; i++) walk.step(1 / 30); };

beforeEach(() => {
  page = new EventTarget();
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  vi.stubGlobal("HTMLElement", class {});
  Object.assign(push, { forward: 0, right: 0, isRunning: false });
  camera = new PerspectiveCamera();
  walk = createWalk(camera, new EventTarget() as unknown as HTMLElement, pad, { groundAt: (x) => x * 0.1, isWall }, () => {});
  walk.start(0, 0, -Math.PI / 2);
});
afterEach(() => { vi.unstubAllGlobals(); });

test("walks north with the W key while the keyboard is in Hebrew", () => {
  key("keydown", "KeyW", "'");
  pass(2);
  expect(camera.position.z).toBeLessThan(-3.5);
  expect(camera.position.x).toBeCloseTo(0);
  key("keyup", "KeyW", "'");
  pass(1);
  const { z } = camera.position;
  pass(1);
  expect(camera.position.z).toBeCloseTo(z);
});

test("stops at a wall and slides along it", () => {
  Object.assign(push, { forward: 0.5, right: 0.8, isRunning: true });
  pass(6);
  expect(camera.position.x).toBeLessThanOrEqual(5);
  expect(camera.position.x).toBeGreaterThan(4.5);
  expect(camera.position.z).toBeLessThan(-10);
});

test("keeps the eye above the ground on a slope, and rests when nothing is pressed", () => {
  push.right = 1;
  pass(1.5);
  push.right = 0;
  pass(3);
  expect(camera.position.y - camera.position.x * 0.1).toBeCloseTo(1.85, 1);
  expect(walk.step(1 / 30)).toBe(false);
});

test("does nothing after leaving the street", () => {
  walk.stop();
  key("keydown", "KeyW", "w");
  expect(walk.isOn()).toBe(false);
});
