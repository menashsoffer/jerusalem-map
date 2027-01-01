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
    along: [-16, 16], out: [-16, 16], up: [-2, 31], triangles: { low: 3500, high: 9000 }, ground: -1.4, top: [29, 31], openings: 28,
    heights: [["the roof of the outer ring", [11.6, 0.4], 10, 13.5], ["the drum", [8.1, 0.3], 15, 19], ["the dome", [4, 0.3], 20, 26], ["the cap of the dome", [0.4, 0.3], 24, 30]],
  },
  generali: {
    outline: [[43.5, -18.2], [54.2, 9.1], [43.2, 16.1], [38.4, 16], [0, 10.4], [0, 0]],
    along: [-1, 55.5], out: [-19.5, 17.5], up: [-2, 29], triangles: { low: 3100, high: 8000 }, ground: -1.5, top: [21.5, 26], openings: 60,
    heights: [["the roof behind the lion", [16, 2], 18, 22.5], ["the higher wing at the back", [47, 0], 20, 27], ["the lion", [1.7, 5.2], 20.9, 23]],
  },
  italianHospital: {
    outline: [[48.5, 0.1], [48.5, 22.5], [42.4, 22.5], [42.4, 39.3], [46.9, 39.3], [46.9, 58.6], [36.7, 58.6], [36.6, 97.3], [13.3, 97.2], [13.3, 94.6], [0, 94.6], [0.1, 78], [18.4, 78], [18.4, 74], [21.5, 74], [21.5, 54.4], [19.8, 54.4], [19.9, 33], [22.7, 33], [22.8, 0]],
    along: [-1, 49.5], out: [-1, 98.5], up: [-5.5, 36.5], triangles: { low: 7400, high: 18000 }, ground: -5, top: [32, 36], openings: 130,
    heights: [["the northern block", [36, 11], 14, 16.5], ["the southern block", [28, 86], 14, 16.5], ["the northern link", [32, 30], 5, 7.6], ["the southern link", [30, 66], 5, 7.6], ["the arcade", [23, 45], 5, 7.6], ["the south western wing", [9, 86], 7, 11], ["the lantern of the chapel", [33.5, 48.8], 18.5, 22], ["the nave", [43, 49.2], 11.5, 15], ["the tower", [19.2, 57.2], 31, 36]],
  },
  notreDame: {
    outline: [[1.8, 89.6], [-0.9, 89.7], [-1.1, 58.9], [-7.5, 58.6], [-7.4, 40], [-5.3, 40.1], [-5.1, 32.9], [-0.5, 33], [0, 0], [9, 0.2], [8.8, 5.2], [46.5, 5.2], [46.9, 16], [13, 16.6], [11.9, 41.8], [16.9, 41.5], [16.7, 39.9], [17.7, 38.7], [19.6, 38.8], [20.6, 40.1], [20.4, 42.3], [18.3, 42.5], [18.2, 52.5], [19.6, 52.3], [21.1, 53.1], [21.3, 54.6], [20.9, 55.6], [19.7, 56.1], [17.9, 56], [16.9, 54.2], [14.3, 54.4], [14.6, 79.2], [45.3, 80], [45.5, 83.4], [50.5, 83.7], [50.5, 92.1], [49.2, 92.1], [49.2, 92.9], [1.8, 92.6]],
    along: [-8.5, 52], out: [-1, 94], up: [-7, 29], triangles: { low: 5900, high: 14000 }, ground: 0, top: [24, 28], openings: 150,
    heights: [["the northern wing", [28, 10.5], 13, 19], ["the southern wing", [28, 86], 14, 19], ["the wing between them", [5, 28], 13, 17.5], ["the first tower", [18.7, 40.6], 21, 26], ["the second tower", [19.2, 54.2], 21, 26]],
  },
  cityHall: {
    outline: [[72.3, 0], [72.3, 33.9], [54.4, 34], [54.4, 35.7], [49.5, 35.6], [49.5, 32.4], [47.8, 32.5], [45.2, 33.8], [43.4, 33.7], [40.1, 32.2], [37.3, 32.2], [37.3, 34.7], [33.6, 34.8], [33.6, 32.7], [-3.2, 32.7], [-3.3, 3.7], [0, 3.6], [0, 0]],
    along: [-4.5, 73.5], out: [-1.5, 37], up: [-5, 29], triangles: { low: 3500, high: 9000 }, ground: -4.5, top: [24, 28.5], openings: 45,
    heights: [["the roof", [12, 16], 19, 24], ["the western entrance tower", [35.4, 33.6], 23, 27], ["the eastern entrance tower", [52, 34.6], 23, 27], ["the round drum behind the entrance", [45, 26.8], 24, 28.5]],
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
    for (const detail of ["low", "high"] as const) expect(lookAround(site.build(detail), spec.outline, spec.ground)).toEqual([]);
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
    // The same for every wall by itself, half a metre before it, because the ground falls along a long front.
    const floating: string[] = [];
    for (const shape of site.build("low")) {
      if (shape.kind !== "wall" || shape.bottom > 1) continue;
      const long = Math.hypot(shape.to[0] - shape.from[0], shape.to[1] - shape.from[1]), way = [(shape.to[0] - shape.from[0]) / long, (shape.to[1] - shape.from[1]) / long];
      const side = Math.sign(-way[1] * (shape.outer[0] - shape.from[0]) + way[0] * (shape.outer[1] - shape.from[1])), count = Math.ceil(long);
      for (let i = 0; i <= count; i++) {
        const far = (long * i) / count, [x, z] = toCity(name, shape.from[0] + way[0] * far - way[1] * side * 0.5, shape.from[1] + way[1] * far + way[0] * side * 0.5), gap = shape.bottom - (groundAt(city.terrain, x, z) - site.placing.y);
        if (gap > 0.1) { floating.push(`${shape.from} to ${shape.to}, ${far.toFixed(0)} m along: ${gap.toFixed(2)} m above the ground`); break; }
      }
    }
    expect(floating).toEqual([]);
    // A building that stands low between slopes keeps its doors free.
    expect(Math.abs(Math.max(...Array.from({ length: ring.length / 2 }, (_, i) => groundAt(city.terrain, ring[i * 2], ring[i * 2 + 1]))) - site.placing.y)).toBeLessThan(2.5);
  });

  // These two open to the street all around, and the hospital has one portal. Its other low openings, and those of the two churches, are windows.
  it.runIf(name === "generali" || name === "cityHall" || name === "italianHospital")("has doors that reach the ground, on the low side of a slope too", () => {
    const wrong: string[] = [];
    let doors = 0;
    for (const shape of site.build("low")) {
      if (shape.kind !== "wall") continue;
      const size = Math.hypot(shape.to[0] - shape.from[0], shape.to[1] - shape.from[1]), step = [(shape.to[0] - shape.from[0]) / size, (shape.to[1] - shape.from[1]) / size];
      const middle = [(shape.from[0] + shape.to[0]) / 2, (shape.from[1] + shape.to[1]) / 2], away = [shape.outer[0] - middle[0], shape.outer[1] - middle[1]], far = Math.hypot(away[0], away[1]);
      for (const { at, sill, wide, tall, fill } of shape.openings ?? []) {
        if (wide < 1.4 || tall < 2 || sill > 2.5 || (name === "italianHospital" && fill !== "wood")) continue;
        doors++;
        const [left, right] = [at - wide / 2, at + wide / 2].map((along) => { const [x, z] = toCity(name, shape.from[0] + step[0] * along + (away[0] / far) * 0.5, shape.from[1] + step[1] * along + (away[1] / far) * 0.5); return groundAt(city.terrain, x, z) - site.placing.y; });
        if (sill > Math.min(left, right) + 0.12 || sill < Math.max(left, right) - 0.95) wrong.push(`${shape.from} at ${at.toFixed(1)}: sill ${sill.toFixed(2)}, ground ${left.toFixed(2)} ${right.toFixed(2)}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(doors).toBeGreaterThan(0);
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
