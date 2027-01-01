import { describe, expect, it } from "vitest";
import { AREAS } from "../data/areas";
import { parseCity } from "../data/cityData";
import { createRoofFinder } from "../data/roofs";
import { streetView, standNear } from "./streetView";

const files = import.meta.glob<string>("../../public/data/*.json", { query: "?raw", import: "default", eager: true });
const city = parseCity(Object.fromEntries(["base", "buildings", "lines", "areas", "edges", "street", "trees"].map((name) => [name, JSON.parse(files[`../../public/data/${name}.json`]) as unknown])) as unknown as Parameters<typeof parseCity>[0]);
const roofAt = createRoofFinder(city.buildings), isTaken = (x: number, z: number, margin?: number): boolean => roofAt(x, z, margin) !== null;

describe("a press on the small map while walking", () => {
  it("stands near the place, outside the houses, with open ground ahead", () => {
    const { minX, minZ, maxX, maxZ } = AREAS[0].ground;
    for (let x = minX + 80; x < maxX - 60; x += 170) for (let z = minZ + 80; z < maxZ - 60; z += 170) {
      const { eye, target } = streetView(city, isTaken, { x, z }, 90), away = Math.hypot(target.x - eye.x, target.z - eye.z);
      expect(Math.hypot(eye.x - x, eye.z - z)).toBeLessThan(130);
      expect(isTaken(eye.x, eye.z, 0.5)).toBe(false);
      for (const ahead of [2, 4]) expect(isTaken(eye.x + ((target.x - eye.x) / away) * ahead, eye.z + ((target.z - eye.z) / away) * ahead)).toBe(false);
    }
  });
});

describe("a place that somebody sent", () => {
  const isWall = (x: number, _z: number, margin = 0): boolean => x < margin;
  it("is kept when there is room, moved a few steps when there is not, and given up inside a house", () => {
    expect(standNear(isWall, 0.6, 5)).toEqual({ x: 0.6, z: 5 });
    const moved = standNear(isWall, 0.4, 5);
    expect(moved && moved.x >= 0.55 && Math.hypot(moved.x - 0.4, moved.z - 5) < 0.6).toBe(true);
    expect(standNear(isWall, -9, 5)).toBeNull();
  });
});
