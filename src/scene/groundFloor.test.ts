import { describe, expect, it } from "vitest";
import { parseCity } from "../data/cityData";
import { findFrontages } from "../data/frontages";
import { isInside } from "../data/geometry";
import { createRoadFinder, createTrackFinder } from "../data/roadFinder";
import { createRoofFinder } from "../data/roofs";
import { planLandmarks } from "../landmarks/landmarks";
import { planGroundFloor, windowsTopOf } from "./groundFloor";
import { planPavementLife } from "./pavementLife";
import { SIGNS } from "./shopKinds";
import { groundAt } from "./terrain";
import { AWNING_EDGE, hasAwning } from "./wallThings";
import areas from "../../public/data/areas.json?raw";
import base from "../../public/data/base.json?raw";
import buildings from "../../public/data/buildings.json?raw";
import edges from "../../public/data/edges.json?raw";
import lines from "../../public/data/lines.json?raw";
import street from "../../public/data/street.json?raw";
import trees from "../../public/data/trees.json?raw";

// The map itself, so that the rules hold for every wall that people will see.
const city = parseCity(Object.fromEntries(Object.entries({ base, buildings, lines, areas, edges, street, trees }).map(([name, text]) => [name, JSON.parse(text)])) as Parameters<typeof parseCity>[0]);
const groundFloor = planGroundFloor(city), shops = groundFloor.units.filter(({ sign }) => sign !== null);

describe("frontages", () => {
  const square = (x: number, z: number): Float32Array => Float32Array.from([x, z, x + 10, z, x + 10, z + 10, x, z + 10]);
  const house = (id: string, ring: Float32Array) => ({ ...city.buildings[0], id, ring, holes: [], height: 10, street: "הרחוב" });
  const lane = { kind: "drive" as const, width: 6, name: "הרחוב", line: Float32Array.from([-50, 20, 50, 20]) };

  it("finds only the wall that looks at the street", () => {
    const [found] = findFrontages({ ...city, buildings: [house("a", square(0, 0))], lines: [lane] });
    expect(found).toHaveLength(1);
    // Corners 2 and 3 of the square lie at z = 10, towards the street.
    expect(found[0]).toMatchObject({ wall: 2, street: "הרחוב", isPedestrian: false });
  });
  it("does not look through a house", () => {
    const [hidden] = findFrontages({ ...city, buildings: [house("a", square(0, -2)), house("b", square(0, 9.5))], lines: [lane] });
    expect(hidden).toHaveLength(0);
  });
});

describe("ground floor", () => {
  it("fills the streets with shops of every kind", () => {
    expect(shops.length).toBeGreaterThan(800);
    expect(new Set(shops.map(({ kind }) => kind)).size).toBe(12);
  });
  it("gives every shop a sign of its own trade", () => {
    for (const { kind, sign } of shops) expect(SIGNS[sign ?? -1].kind).toBe(kind);
  });
  it("keeps every opening tall enough to walk through and below the painted storeys", () => {
    for (const { floor, opening, top, building } of groundFloor.units) {
      expect(opening - floor).toBeGreaterThan(1.9);
      expect(opening).toBeLessThan(top);
      expect(top).toBeLessThanOrEqual(windowsTopOf(city.buildings[building]) + 0.02);
    }
  });
  it("invents no shop in a named place, unless it is mapped as a place of business", () => {
    for (const { building } of shops) {
      const { name, use } = city.buildings[building];
      if (name) expect(["retail", "commercial", "hotel", "office"]).toContain(use);
    }
  });
  it("covers every street wall from end to end without gaps", () => {
    groundFloor.stretches.forEach((walls, index) => {
      const { ring } = city.buildings[index];
      for (const [wall, row] of walls) {
        const i = wall * 2, next = (i + 2) % ring.length, length = Math.hypot(ring[next] - ring[i], ring[next + 1] - ring[i + 1]);
        expect(row[0].from).toBe(0);
        expect(row[row.length - 1].to).toBeCloseTo(length, 3);
        for (let at = 1; at < row.length; at++) expect(row[at].from).toBeCloseTo(row[at - 1].to, 6);
      }
    });
  });
});

describe("pavement", () => {
  const placed = planPavementLife(city, groundFloor, createRoofFinder(city.buildings));
  it("leaves the door of every shop free", () => {
    const goods = (["fruit", "flowers", "bookcart", "rail", "stand", "bistro"] as const).flatMap((model) => placed[model] ?? []);
    expect(goods.length).toBeGreaterThan(150);
    const blocked = shops.filter(({ x, z, turn, wide, luck }) => {
      // The door is one metre wide, right after the stone at the end that shopGlass.ts chooses.
      const along = (luck < 0.5 ? 1 : -1) * (wide / 2 - 0.72), doorX = x - Math.sin(turn) * along, doorZ = z + Math.cos(turn) * along;
      return goods.some((item) => {
        const dx = item.x - doorX, dz = item.z - doorZ, out = dx * Math.cos(turn) + dz * Math.sin(turn);
        return out > 0 && out < 0.7 && Math.abs(dz * Math.cos(turn) - dx * Math.sin(turn)) < 1.3;
      });
    });
    // Where two walls meet in a corner, the stall of one shop may still reach the door of the other.
    expect(blocked.length).toBeLessThan(shops.length * 0.01);
  });
  it("leaves the doors of houses free", () => {
    const things = (["cabinet", "bicycle", "planter"] as const).flatMap((model) => (placed[model] ?? []).map((item) => ({ ...item, half: model === "bicycle" ? 0.82 : model === "cabinet" ? 0.46 : 0.25 })));
    const blocked = groundFloor.units.filter(({ sign }) => sign === null).filter(({ x, z, turn }) => things.some((item) => {
      const dx = item.x - x, dz = item.z - z, out = dx * Math.cos(turn) + dz * Math.sin(turn);
      return Math.hypot(dx, dz) < 3 && out > 0 && out < 0.8 && Math.abs(dz * Math.cos(turn) - dx * Math.sin(turn)) < 0.72 + item.half;
    }));
    expect(blocked.length).toBeLessThan(12);
  });
  it("hangs awnings above the heads of people, from end to end", () => {
    const covered = shops.filter((shop) => hasAwning(city, shop));
    expect(covered.length).toBeGreaterThan(400);
    for (const { x, z, turn, wide, opening } of covered) for (let along = -wide / 2; along <= wide / 2; along += 0.5) {
      const ground = groundAt(city.terrain, x + Math.cos(turn) * AWNING_EDGE.out - Math.sin(turn) * along, z + Math.sin(turn) * AWNING_EDGE.out + Math.cos(turn) * along) + 0.2;
      expect(opening - AWNING_EDGE.below - ground).toBeGreaterThan(2.05);
    }
  });
  it("sets parasols clear of each other", () => {
    const parasols = placed.parasol ?? [];
    parasols.forEach((a, i) => parasols.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2.64)));
  });
  it("keeps roads, tracks and houses clear", () => {
    const isRoad = createRoadFinder(city), isTrack = createTrackFinder(city), all = Object.values(placed).flat();
    expect(all.length).toBeGreaterThan(2000);
    for (const { x, z } of all) {
      expect(isRoad(x, z)).toBe(false);
      expect(isTrack(x, z)).toBe(false);
    }
    // Every eleventh one against every building: enough to notice a mistake, quick enough to run each time.
    for (const { x, z } of all.filter((_, i) => i % 11 === 0)) expect(city.buildings.some(({ ring, holes }) => isInside(ring, x, z) && !holes.some((hole) => isInside(hole, x, z)))).toBe(false);
  });
});

describe("beside the landmarks", () => {
  const plan = planLandmarks(city), beside = planGroundFloor(city, { isReplaced: (index) => plan.replaced.has(index), isStone: plan.isStone });
  it("gives replaced buildings no shops or doors, and opens none into the city wall", () => {
    expect(beside.units.filter(({ building }) => plan.replaced.has(building))).toEqual([]);
    expect(beside.units.filter(({ x, z, turn }) => [0.05, 0.3, 0.6, 1].some((out) => plan.isStone(x + Math.cos(turn) * out, z + Math.sin(turn) * out)))).toEqual([]);
    expect(beside.units.length).toBeGreaterThan(groundFloor.units.length - 20);
  });
});
