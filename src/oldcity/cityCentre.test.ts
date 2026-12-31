import { MeshStandardMaterial, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { parseCity } from "../data/cityData";
import { distanceToLine, isInside } from "../data/geometry";
import { FACTS_ONLY, LANDMARKS } from "../landmarks/facts";
import { createLandmarks, planLandmarks } from "../landmarks/landmarks";
import type { StoneSet } from "../landmarks/stones";
import { groundAt } from "../scene/terrain";
import { CENTRE, CENTRE_NAMES, type CentreName } from "./cityCentre";
import { heightAt, lookAround, topOf, type Spec } from "./pictures";
import { check, cornersOf, type Shape } from "./shapeList";

/** What each building was ordered with: the mapped outline in its own metres, its limits, and heights at spots of the plan. */
const ORDERED: Record<CentreName, Spec> = {
  ethiopian: {
    outline: [[3.3, -13.8], [7.8, -11.8], [11.3, -8.5], [13.5, -4.2], [14.1, 0.6], [13.3, 4.9], [10.9, 9], [7.2, 12.1], [2.7, 13.9], [-1.4, 14.1], [-4.5, 13.5], [-8.9, 11.1], [-12.2, 7.4], [-13.4, 4.9], [-14.3, 0], [-13.4, -5], [-10.8, -9.3], [-6.8, -12.5], [-2, -14]],
    along: [-16, 16], out: [-16, 16], up: [-2, 31], triangles: { low: 3500, high: 9000 }, top: [29, 31], openings: 28,
    heights: [["the roof of the outer ring", [11.6, 0.4], 10, 13.5], ["the drum", [8.1, 0.3], 15, 19], ["the dome", [4, 0.3], 20, 26], ["the cap of the dome", [0.4, 0.3], 24, 30]],
  },
  notreDame: {
    outline: [[1.8, 89.6], [-0.9, 89.7], [-1.1, 58.9], [-7.5, 58.6], [-7.4, 40], [-5.3, 40.1], [-5.1, 32.9], [-0.5, 33], [0, 0], [9, 0.2], [8.8, 5.2], [46.5, 5.2], [46.9, 16], [13, 16.6], [11.9, 41.8], [16.9, 41.5], [16.7, 39.9], [17.7, 38.7], [19.6, 38.8], [20.6, 40.1], [20.4, 42.3], [18.3, 42.5], [18.2, 52.5], [19.6, 52.3], [21.1, 53.1], [21.3, 54.6], [20.9, 55.6], [19.7, 56.1], [17.9, 56], [16.9, 54.2], [14.3, 54.4], [14.6, 79.2], [45.3, 80], [45.5, 83.4], [50.5, 83.7], [50.5, 92.1], [49.2, 92.1], [49.2, 92.9], [1.8, 92.6]],
    along: [-8.5, 52], out: [-1, 94], up: [-7, 29], triangles: { low: 5900, high: 14000 }, top: [24, 28], openings: 150,
    heights: [["the northern wing", [28, 10.5], 13, 19], ["the southern wing", [28, 86], 14, 19], ["the wing between them", [5, 28], 13, 17.5], ["the first tower", [18.7, 40.6], 21, 26], ["the second tower", [19.2, 54.2], 21, 26]],
  },
};
const files = import.meta.glob<string>("../../public/data/*.json", { query: "?raw", import: "default", eager: true });
const city = parseCity(Object.fromEntries(["base", "buildings", "lines", "areas", "edges", "street", "trees"].map((name) => [name, JSON.parse(files[`../../public/data/${name}.json`])])) as unknown as Parameters<typeof parseCity>[0]);
const plain = new MeshStandardMaterial(), stones: StoneSet = { material: () => plain, all: [plain], setNight: () => undefined };
const plan = planLandmarks(city), layer = createLandmarks(city, plan, stones, () => plain, "low");
const toCity = (name: CentreName, along: number, out: number): [number, number] => { const { x, z, along: [ax, az] } = CENTRE[name].placing; return [x + ax * along - az * out, z + az * along + ax * out]; };

/** Corners of a shape. A turned one gives the corners of its own sides, not of the square around it. */
const cornersOfFoot = (shape: Shape): readonly (readonly [number, number, number])[] => shape.kind !== "turned" ? cornersOf(shape)
  : shape.profile.flatMap(([radius, up]) => Array.from({ length: shape.sides }, (_, i) => { const a = (shape.turn ?? 0) + (i * 2 * Math.PI) / shape.sides; return [shape.middle[0] + radius * Math.cos(a), up, shape.middle[1] + radius * Math.sin(a)] as const; }));

describe.each(CENTRE_NAMES)("the city centre: %s", (name) => {
  const site = CENTRE[name], spec = ORDERED[name], index = city.buildings.findIndex(({ id }) => id === site.id), { ring } = city.buildings[index];

  it("keeps to the limits and the heights that it was ordered with", () => {
    expect(site.top).toBeGreaterThanOrEqual(spec.top[0]);
    expect(site.top).toBeLessThanOrEqual(spec.top[1]);
    for (const detail of ["low", "high"] as const) {
      const shapes = site.build(detail);
      expect(check(shapes, { ...spec, triangles: spec.triangles[detail] })).toEqual([]);
      expect(Math.abs(topOf(shapes) - site.top)).toBeLessThan(0.3);
      for (const [what, spot, from, to] of spec.heights) { const height = heightAt(shapes, spot); expect(height, what).toBeGreaterThanOrEqual(from); expect(height, what).toBeLessThanOrEqual(to); }
      expect(shapes.reduce((sum, shape) => sum + (shape.kind === "wall" ? (shape.openings?.length ?? 0) : 0), 0)).toBeGreaterThanOrEqual(spec.openings);
      expect(shapes).toEqual(site.build(detail));
    }
  });

  it("has no holes, no bare ground inside its outline and no hidden windows", () => {
    for (const detail of ["low", "high"] as const) expect(lookAround(site.build(detail), spec.outline)).toEqual([]);
  }, 30_000);

  it("stands on its mapped outline and on the ground", () => {
    // The outline that the builder got is the one of the map.
    for (const [along, out] of spec.outline) {
      const [x, z] = toCity(name, along, out);
      let nearest = Infinity;
      for (let i = 0; i < ring.length; i += 2) nearest = Math.min(nearest, Math.hypot(ring[i] - x, ring[i + 1] - z));
      expect(nearest, `${along} ${out}`).toBeLessThan(0.6);
    }
    // No wall hangs in the air: at every corner the stone begins below the ground.
    const lowest = Math.min(...site.build("low").flatMap((shape) => cornersOf(shape).map(([, up]) => up)));
    for (let i = 0; i < ring.length; i += 2) expect(groundAt(city.terrain, ring[i], ring[i + 1]) - site.placing.y).toBeGreaterThan(lowest - 0.05);
    // A building that stands low between slopes keeps its doors free.
    expect(Math.abs(Math.max(...Array.from({ length: ring.length / 2 }, (_, i) => groundAt(city.terrain, ring[i * 2], ring[i * 2 + 1]))) - site.placing.y)).toBeLessThan(2.5);
  });

  it("takes the place of the ordinary building, opens its own card, and blocks the way", () => {
    expect(plan.replaced.get(index)).toBe(name);
    expect(plan.cleared.has(index)).toBe(false);
    expect(LANDMARKS[name].facts.every(({ source }) => source.length > 0)).toBe(true);
    expect(plan.places.filter((place) => place.name === name)).toHaveLength(1);
    const [[, spot]] = spec.heights, [x, z] = toCity(name, ...spot);
    expect(isInside(ring, x, z)).toBe(true);
    const hit = layer.pick(new Raycaster(new Vector3(x, 1000, z), new Vector3(0, -1, 0)));
    expect(hit?.name).toBe(name);
    expect(hit?.building).toBe(FACTS_ONLY.has(name) ? null : index);
    // Whatever stands at the height of a person also stops one, on the outline and beside it.
    const low = site.build("high").flatMap((shape) => cornersOfFoot(shape).filter(([, up]) => up < 2).map(([along, , out]) => [along, out] as const));
    const closed = new Float32Array([...ring, ring[0], ring[1]]);
    expect(low.filter(([along, out]) => !isInside(ring, ...toCity(name, along, out)) && distanceToLine(closed, ...toCity(name, along, out)) > 0.35 && !plan.isStone(...toCity(name, along, out)))).toEqual([]);
    for (const [a0, a1, b0, b1] of site.solid) expect(plan.isStone(...toCity(name, (a0 + a1) / 2, (b0 + b1) / 2))).toBe(true);
  });
});
