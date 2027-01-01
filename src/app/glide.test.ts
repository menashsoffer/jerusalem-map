import { describe, expect, test } from "vitest";
import type { Pose } from "./arc";
import { createGlide, type Air, type Push } from "./glide";

const none: Push = { forward: 0, right: 0, up: 0, turn: 0, isFast: false }, DEGREE = Math.PI / 180, WEST = Math.PI;
/** A slope of 1 in 10, a street of houses 12 m high and a tower of 90 m. */
const ground = (x: number): number => 700 + x / 10;
const air: Air = {
  groundAt: (x) => ground(x),
  roofAt: (x, z) => (Math.abs(z) < 40 && x > 200 && x < 260 ? ground(230) + 90 : Math.abs(z) < 60 && x > 60 && x < 180 ? ground(120) + 12 : null),
  inside: (x, z) => ({ x: Math.min(Math.max(x, -1000), 1500), z: Math.min(Math.max(z, -800), 800) }),
};
const above = ({ x, y }: Pose): number => y - ground(x);
const fly = (push: Partial<Push>, seconds: number, { step = 1 / 60, height = 60, yaw = 0, x = 0 } = {}) => {
  const glide = createGlide(air);
  glide.start({ x, y: ground(x) + height, z: 0, yaw, pitch: -0.4 });
  let clear = Infinity, jump = 0, { y } = glide.eye;
  for (let i = 0; i < Math.round(seconds / step); i++) {
    glide.step({ ...none, ...push }, step);
    clear = Math.min(clear, glide.eye.y - (air.roofAt(glide.eye.x, glide.eye.z) ?? ground(glide.eye.x)));
    jump = Math.max(jump, Math.abs(glide.eye.y - y) / step);
    ({ y } = glide.eye);
  }
  return { glide, eye: glide.eye, clear, jump };
};

describe("the way", () => {
  test("yaw 0 is east, and to the right of it is south", () => {
    const west = fly({ forward: 1 }, 3, { height: 300, yaw: WEST }).eye;
    expect(west.x).toBeLessThan(-60);
    expect(Math.abs(west.z)).toBeLessThan(1);
    expect(fly({ forward: 1 }, 2, { height: 300, yaw: Math.PI / 2 }).eye.z).toBeGreaterThan(30);
    expect(fly({ right: 1 }, 2, { height: 300 }).eye.z).toBeGreaterThan(30);
  });
  test("looking down does not sink", () => expect(Math.abs(above(fly({ forward: 1 }, 2, { height: 300, yaw: WEST }).eye) - 300)).toBeLessThan(6));
  test("slow near the roofs, quick high up, twice as quick with the fast key, and no quicker across", () => {
    const speed = (push: Partial<Push>, height: number): number => { const { x, z } = fly(push, 5, { height, yaw: WEST }).eye; return Math.hypot(x, z) / 5; };
    const quick = speed({ forward: 1 }, 300);
    expect(speed({ forward: 1 }, 25)).toBeGreaterThan(9);
    expect(speed({ forward: 1 }, 25)).toBeLessThan(18);
    expect(quick).toBeGreaterThan(42);
    expect(quick).toBeLessThan(75);
    expect(speed({ forward: 1, isFast: true }, 300) / quick).toBeCloseTo(2, 0);
    expect(speed({ forward: 1, right: 1 }, 300)).toBeLessThan(quick * 1.06);
  });
  test("the same at 10 and at 120 pictures a second, and a long pause is no leap", () => {
    const ends = [1 / 120, 1 / 60, 1 / 30, 0.1].map((step) => fly({ forward: 1, right: 0.4, turn: 0.2 }, 6, { step, height: 200, yaw: WEST }).eye);
    for (const { x, z } of ends) expect(Math.hypot(x - ends[0].x, z - ends[0].z)).toBeLessThan(14);
    expect(fly({ forward: 1 }, 9, { step: 9 }).eye.x).toBeLessThan(12);
  });
  test("stays on the map", () => expect(fly({ forward: 1, isFast: true }, 40, { height: 300, yaw: WEST }).eye.x).toBeGreaterThanOrEqual(-1000));
  test("glides on a little and then rests", () => {
    const { glide, eye } = fly({ forward: 1 }, 3, { height: 300, yaw: WEST }), from = eye.x;
    let pictures = 0;
    while (glide.step(none, 1 / 60) && pictures < 300) pictures++;
    expect(pictures).toBeLessThan(90);
    expect(from - eye.x).toBeGreaterThan(2);
    expect(from - eye.x).toBeLessThan(45);
  });
});

describe("the height", () => {
  test.each([[15, false], [30, false], [60, false], [15, true], [30, true], [60, true]])("rises over the tower without a jump and goes on, from %d m, fast: %s", (height, isFast) => {
    const { eye, clear, jump } = fly({ forward: 1, isFast }, 25, { step: 1 / 30, height });
    expect(clear).toBeGreaterThan(5);
    expect(jump).toBeLessThan(60);
    expect(eye.x).toBeGreaterThan(280);
  });
  test("a start right before the tower waits until the eye is over it", () => {
    const { eye, clear } = fly({ forward: 1 }, 20, { height: 15, x: 196 });
    expect(clear).toBeGreaterThan(5);
    expect(eye.x).toBeGreaterThan(270);
  });
  test.each([3, 5, 8].flatMap((deep) => [40, 90].flatMap((high) => [[deep, high, false], [deep, high, true]] as const)))("a tower only %d m deep and %d m high does not hold it up, fast: %s", (deep, high, isFast) => {
    for (let x = 100; x < 106; x += 0.7) {
      const glide = createGlide({ ...air, groundAt: () => 700, roofAt: (at, z) => (at > x && at < x + deep && Math.abs(z) < 12 ? 700 + high : null) });
      glide.start({ x: 80, y: 715, z: 0, yaw: 0, pitch: 0 });
      let clear = Infinity;
      for (let i = 0; i < 900; i++) {
        glide.step({ ...none, forward: 1, isFast }, 1 / 60);
        if (glide.eye.x > x && glide.eye.x < x + deep) clear = Math.min(clear, glide.eye.y - 700 - high);
      }
      expect(glide.eye.x).toBeGreaterThan(x + 30);
      expect(clear).toBeGreaterThan(8);
    }
  });
  test("an eye that rests beside a tower stays where it is", () => {
    const { glide, eye } = fly({}, 3, { height: 20, x: 190 });
    expect(above(eye)).toBeCloseTo(20, 1);
    expect(glide.step(none, 1 / 60)).toBe(false);
  });
  test("between 12 and 600 m", () => {
    expect(above(fly({ up: 1 }, 60).eye)).toBeLessThanOrEqual(600.01);
    expect(above(fly({ up: -1 }, 30).eye)).toBeGreaterThanOrEqual(11.99);
  });
  test("one press goes up at once, also over a roof that holds the eye higher than it was asked to be", () => {
    const { glide, eye } = fly({ up: -1 }, 10, { x: 120, height: 30 }), before = eye.y;
    glide.rise(20);
    for (let i = 0; i < 180; i++) glide.step(none, 1 / 60);
    expect(eye.y - before).toBeCloseTo(20, 0);
  });
});

test("looks 15 degrees up and 80 degrees down at most", () => {
  const glide = createGlide(air);
  glide.start({ x: 0, y: 800, z: 0, yaw: 0, pitch: 0 });
  glide.look(0.5, 9);
  expect(glide.eye.pitch).toBeCloseTo(15 * DEGREE);
  glide.look(0.5, -9);
  expect(glide.eye.pitch).toBeCloseTo(-80 * DEGREE);
  expect(glide.eye.yaw).toBeCloseTo(1);
});
