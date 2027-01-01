import { describe, expect, it } from "vitest";
import hillsText from "../../public/data/hills.json?raw";
import { AREAS, unionOf } from "../data/areas";
import { createHillLights, hillTowns, planFarLights, type House, type Lamp } from "./farLights";
import { heightOn, townAt, type HillsFile } from "./hills";

const file = JSON.parse(hillsText) as HillsFile, map = unionOf(AREAS.map(({ ground }) => ground));
const towns = hillTowns(file, map), lamps: Lamp[] = Array.from({ length: 300 }, (_, i) => ({ x: i, y: 760, z: 0 })), houses: House[] = Array.from({ length: 500 }, (_, i) => ({ id: i, x: i, z: 50, ground: 750, height: 12, wide: 10 }));

describe("lights seen from far away", () => {
  it("are never more than asked for, the same on every visit, and of both kinds", () => {
    for (const limit of [0, 1, 50, 900, 99_999]) expect(planFarLights(lamps, houses, limit).size.length).toBeLessThanOrEqual(limit);
    const some = planFarLights(lamps, houses, 400);
    expect(planFarLights(lamps, houses, 400)).toEqual(some);
    const z = [...some.position].filter((_, i) => i % 3 === 2);
    expect(z.filter((value) => value === 0).length).toBeGreaterThan(100);
    expect(z.filter((value) => value > 40).length).toBeGreaterThan(100);
    expect(planFarLights([], [], 10).position.length).toBe(0);
  });
  it("stand on the hills, in the towns that are drawn there, and never on the map itself", () => {
    const all = [...towns.lamps.map(({ x, y, z }) => ({ x, y, z })), ...towns.houses.map(({ x, ground: y, z }) => ({ x, y, z }))];
    expect(all.length).toBeGreaterThan(1500);
    for (const { x, y, z } of all) {
      expect(x > map.minX && x < map.maxX && z > map.minZ && z < map.maxZ).toBe(false);
      expect(townAt(x, z)).toBeGreaterThanOrEqual(0.3);
      expect(y - heightOn(file, x, z)).toBeGreaterThan(1);
      expect(y - heightOn(file, x, z)).toBeLessThan(10);
    }
  });
  it("read the hills right on the points of the grid and between them", () => {
    const { minX, minZ, step, cols, heights } = file;
    expect(heightOn(file, minX + 7 * step, minZ + 3 * step)).toBeCloseTo(heights[3 * cols + 7], 6);
    expect(heightOn(file, minX + 7.5 * step, minZ + 3 * step)).toBeCloseTo((heights[3 * cols + 7] + heights[3 * cols + 8]) / 2, 6);
    expect(Number.isFinite(heightOn(file, 1e6, -1e6))).toBe(true);
  });
  it("go out by day", () => {
    const lights = createHillLights(file, map, "low");
    lights.show(0, 1, 0.00016);
    expect(lights.points.visible).toBe(false);
    lights.show(1, 0.6, 0.00016);
    expect(lights.points.visible).toBe(true);
    expect(lights.points.geometry.getAttribute("position").count).toBeLessThanOrEqual(2600);
  });
});
