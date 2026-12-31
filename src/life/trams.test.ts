import { expect, it } from "vitest";
import type { City } from "../data/cityData";
import { TRAM_LENGTH_M, TRAM_PAIR } from "../scene/tram";
import { createTrams } from "./trams";

const STOPS = [400, 1100, 1700];
const city = { street: { rails: [Float32Array.from([0, 0, 2000, 0]), Float32Array.from([0, 9, 30, 9])], railStops: [STOPS, []] } } as unknown as City;

it("halts with its middle at the platform and keeps its distance", () => {
  const { cars, step } = createTrams(city), halts = new Set<number>();
  let before = cars.map(({ x }) => x);
  for (let i = 0; i < 20 * 60 * 10; i++) {
    step(1 / 20);
    const fronts: number[] = [];
    for (let k = 0; k < cars.length; k += TRAM_PAIR.length) {
      const { x } = cars[k];
      if (x > 1e5) continue;
      fronts.push(x);
      // It never leaps, except when it leaves the map and starts again.
      if (before[k] < 1e5 && x > before[k]) expect(x - before[k]).toBeLessThan(0.5);
      if (x === before[k]) halts.add(Math.round((x + TRAM_PAIR[0].behind - TRAM_LENGTH_M / 2) / 10) * 10);
    }
    fronts.sort((a, b) => a - b).forEach((x, at) => { if (at > 0) expect(x - fronts[at - 1]).toBeGreaterThan(TRAM_LENGTH_M); });
    before = cars.map(({ x }) => x);
  }
  expect([...halts].sort((a, b) => a - b)).toEqual(STOPS);
});

it("is 33.1 m long and coupled in pairs", () => {
  expect(TRAM_PAIR).toHaveLength(10);
  expect(TRAM_PAIR[4].behind + 4).toBeCloseTo(33.1);
});
