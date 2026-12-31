import { expect, it } from "vitest";
import type { City, RoadPiece } from "../data/cityData";
import { distanceToLine } from "../data/geometry";
import { createTraffic } from "./traffic";
import { createWalkers } from "./walkers";

const road = (from: number, to: number, line: number[], oneWay = false): RoadPiece => ({
  from, to, lengthM: Math.hypot(line[2] - line[0], line[3] - line[1]), speedKmh: 40, oneWay, width: 10, roadClass: "tertiary", line: Float32Array.from(line),
});
// A crossroads with traffic lights in the middle; the road to the east is one way.
const roads = [road(0, 1, [-100, 0, 0, 0]), road(1, 2, [0, 0, 100, 0], true), road(2, 4, [100, 0, 0, 100], true), road(3, 1, [0, -100, 0, 0]), road(1, 4, [0, 0, 0, 100])];
const city = {
  roads, roadNodes: [0, 1, 2, 3, 4].map((id) => ({ id, x: 0, z: 0 })), street: { signals: [1], stopLines: [{ road: 0, isReversed: false, at: 90, node: 1, x: -10, z: 2.5, turn: 0, wide: 4, hasArm: false, post: 3 }, { road: 3, isReversed: false, at: 90, node: 1, x: -2.5, z: -10, turn: Math.PI / 2, wide: 4, hasArm: false, post: 3 }],
    crossings: [{ x: -50, z: 0, turn: 0, wide: 10, deep: 4, hasLights: false, stopLine: null, ends: [true, true] }], yields: [{ road: 0, isReversed: false, at: 47.4, crossing: 0 }] },
  // A footway drawn on the road itself.
  lines: [{ kind: "walk", width: 2, name: null, line: Float32Array.from([-90, 1, -10, 1]) }],
} as unknown as City;

it("never lets crossing streets have green together, and gives each its turn", () => {
  const traffic = createTraffic(city, 0);
  let main = 0, side = 0;
  for (let second = 0; second < 60; second++) {
    traffic.step(1, { x: 0, z: 0 });
    const [along, across] = [traffic.isGreen(1, 1, 0), traffic.isGreen(1, 0, 1)];
    expect(along && across).toBe(false);
    main += Number(along);
    side += Number(across);
  }
  expect(main).toBeGreaterThan(10);
  expect(side).toBeGreaterThan(10);
});

it("keeps cars on the road and on the right-hand side", () => {
  const traffic = createTraffic(city, 6);
  for (let step = 0; step < 400; step++) {
    traffic.step(0.1, { x: 0, z: 0 });
    for (const { x, z, turn } of traffic.vehicles) {
      if (x > 1e5) continue;
      expect(Math.min(...roads.map(({ line }) => distanceToLine(line, x, z)))).toBeLessThan(6);
      if (x < -20 && x > -80) expect(Math.sign(z)).toBe(Math.sign(Math.cos(turn)));
    }
  }
});

it("stops before the line while the light is not green", () => {
  const traffic = createTraffic(city, 5);
  let waited = 0;
  for (let step = 0; step < 6000; step++) {
    traffic.step(0.1, { x: 0, z: 0 });
    for (const { x, z, turn } of traffic.vehicles) {
      const isWaiting = Math.cos(turn) > 0.9 && z > 0 && x > -20 && x < -11.5 && !traffic.isGreen(1, 1, 0);
      waited += Number(isWaiting);
    }
  }
  expect(waited).toBeGreaterThan(20);
});

it("keeps people off the road, except on a crossing", () => {
  const crossed = new Set<number>(), isRoad = (_: number, z: number): boolean => Math.abs(z) < 5;
  const { people, step } = createWalkers(city, { roofAt: () => null, isRoad, canCross: () => true }, crossed, 20);
  let used = 0, free = 0;
  for (let i = 0; i < 240; i++) {
    step(0.5, { x: 0, z: 0 });
    used += crossed.size;
    free += Number(crossed.size === 0);
    expect(people.filter(({ x, z }) => Math.abs(z) < 4 && Math.abs(x + 50) > 2)).toHaveLength(0);
  }
  expect(used).toBeGreaterThan(0);
  expect(free).toBeGreaterThan(20);
});

it("lets nobody start over a crossing while the light for people is red", () => {
  const crossed = new Set<number>();
  const { step } = createWalkers(city, { roofAt: () => null, isRoad: (_, z) => Math.abs(z) < 5, canCross: () => false }, crossed, 20);
  for (let i = 0; i < 50; i++) step(0.5, { x: 0, z: 0 });
  expect(crossed.size).toBe(0);
});

it("keeps cars before a crossing that people are on", () => {
  const traffic = createTraffic(city, 5, new Set([0]));
  let waited = 0;
  for (let step = 0; step < 6000; step++) {
    traffic.step(0.1, { x: 0, z: 0 });
    waited += traffic.vehicles.filter(({ x, z, turn }) => Math.cos(turn) > 0.9 && z > 0 && x > -60 && x < -53).length;
  }
  expect(waited).toBeGreaterThan(20);
});
