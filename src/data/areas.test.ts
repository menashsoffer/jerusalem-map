import { describe, expect, it } from "vitest";
import { AREAS, distanceTo, keepInside, LOWEST_M, unionOf } from "./areas";
import { parseCity, type City } from "./cityData";
import { joinCity } from "./joinCity";
import { distanceToLine } from "./geometry";
import { DATA_FILES, FOLDERS } from "../../tools/data_files.mjs";
import { groundAt, groundRect } from "../scene/terrain";

const files = import.meta.glob<string>("../../public/data/**/*.json", { query: "?raw", import: "default", eager: true });
const text = (name: string): string => files[`../../public/data/${name}.json`];
const NAMES = ["base", "buildings", "lines", "areas", "edges", "street"];
const trees: unknown = JSON.parse(text("trees"));
const cities = AREAS.map(({ folder }) => parseCity({ ...Object.fromEntries(NAMES.map((name) => [name, JSON.parse(text(folder + name))])), trees } as unknown as Parameters<typeof parseCity>[0]));
const [center, oldCity] = cities, joined = joinCity(center, oldCity);

describe("the areas of the map", () => {
  it("lists the ground and the size of the files as they are", () => {
    AREAS.forEach(({ folder, ground, bytes }, i) => {
      expect(groundRect(cities[i].terrain)).toEqual(ground);
      const names = [...NAMES, ...(folder ? [] : ["trees"])];
      expect(names.reduce((sum, name) => sum + new TextEncoder().encode(text(folder + name)).length, 0)).toBe(bytes);
    });
    expect(Math.min(...cities.map(({ terrain }) => Math.min(...terrain.heights)))).toBeCloseTo(LOWEST_M, 0);
  });

  it("packs the files of every area into the page", () => {
    expect(FOLDERS).toEqual(AREAS.map(({ folder }) => folder));
    expect(DATA_FILES.map((name) => `../../public/data/${name}.json`).sort()).toEqual(Object.keys(files).sort());
  });

  it("holds every building once, in the area where its middle stands", () => {
    const ids = joined.buildings.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    cities.forEach(({ buildings }, i) => { for (const { centre } of buildings) expect(distanceTo(AREAS[i].ground, centre.x, centre.z)).toBeLessThan(2); });
  });

  it("meets at one height along the border", () => {
    const { ground } = AREAS[1];
    for (let z = ground.minZ; z < AREAS[0].ground.maxZ; z += 5) expect(groundAt(oldCity.terrain, ground.minX, z)).toBeCloseTo(groundAt(center.terrain, ground.minX, z), 2);
  });
});

describe("two areas as one city", () => {
  it("keeps the numbers of the first and lets the second follow", () => {
    expect(joined.buildings[10]).toBe(center.buildings[10]);
    expect(joined.buildings[center.buildings.length + 10]).toBe(oldCity.buildings[10]);
    expect(joined.lines).toHaveLength(center.lines.length + oldCity.lines.length);
  });

  it("knows the ground of both", () => {
    for (const [x, z] of [[-60, 60], [1290, 500], [1320, 510], [1800, 300], [2200, 1300]]) {
      const own: City = x < 1303 ? center : oldCity;
      expect(groundAt(joined.terrain, x, z)).toBeCloseTo(groundAt(own.terrain, x, z), 3);
    }
  });

  it("joins the roads at the border", () => {
    const at = (id: number): { x: number; z: number } => joined.roadNodes[id];
    for (const { from, to, line } of joined.roads) {
      expect(distanceToLine(line, at(from).x, at(from).z)).toBeLessThan(1.5);
      expect(distanceToLine(line, at(to).x, at(to).z)).toBeLessThan(1.5);
    }
    joined.roadNodes.forEach((node, index) => { expect(node.id).toBe(index); });
    // From City Hall one can drive on into the Old City's side.
    const next = new Map<number, number[]>();
    for (const { from, to, oneWay } of joined.roads) { next.set(from, [...(next.get(from) ?? []), to]); if (!oneWay) next.set(to, [...(next.get(to) ?? []), from]); }
    const start = center.roads[0].from, seen = new Set([start]), queue = [start];
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) for (const other of next.get(node) ?? []) if (!seen.has(other)) { seen.add(other); queue.push(other); }
    expect([...seen].filter((node) => at(node).x > 1500).length).toBeGreaterThan(50);
  });

  it("points stop lines and crossings at their own roads", () => {
    const { street } = joined;
    for (const { road, x, z } of street.stopLines) expect(distanceToLine(joined.roads[road].line, x, z)).toBeLessThan(12);
    for (const { stopLine } of street.crossings) if (stopLine !== null) expect(street.stopLines[stopLine]).toBeDefined();
    for (const { road, crossing } of street.yields) expect(distanceToLine(joined.roads[road].line, street.crossings[crossing].x, street.crossings[crossing].z)).toBeLessThan(12);
  });
});

describe("the edge of the map", () => {
  const rects = AREAS.map(({ ground }) => ground);
  it("lets one cross from one area to the other", () => {
    for (let x = 1100; x < 1500; x += 20) expect(keepInside(rects, x, 400, 150)).toEqual({ x, z: 400 });
  });
  it("stops at the outer edges, also where only one of the two has ground", () => {
    expect(keepInside(rects, -5000, 0, 150)).toEqual({ x: -1147, z: 0 });
    expect(keepInside(rects, 1303, -600, 150).x).toBe(1153);
    expect(keepInside(rects, 1900, 5000, 150)).toEqual({ x: 1900, z: 1196 });
    expect(unionOf(rects)).toEqual({ minX: -1297, minZ: -1214, maxX: 2263, maxZ: 1346 });
  });
});
