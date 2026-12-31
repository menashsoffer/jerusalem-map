import { DoubleSide, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { parseCity } from "../data/cityData";
import { isInside } from "../data/geometry";
import { createRoofFinder } from "../data/roofs";
import { planLandmarks } from "../landmarks/landmarks";
import { Mason } from "../landmarks/mason";
import type { StoneSet } from "../landmarks/stones";
import { groundAt } from "../scene/terrain";
import { buildAlley } from "./alley";
import { isInAlley, isStall, outsideAlleys, shapesOf, VAULT_STEPS, WAY_M } from "./alleys";
import { drawShapes } from "./draw";
import { buildHurva, HURVA_PLACE, HURVA_TOP_M } from "./hurva";
import { createAlleys, createDomes } from "./layers";
import { buildOldRoof } from "./oldRoof";
import { buildRedeemer, REDEEMER_PLACE, REDEEMER_SOLID, REDEEMER_TOP_M } from "./redeemer";
import { createDomeFinder, domesOf, isInOldCity } from "./roofs";
import { check, cornersOf, trianglesOf, type Shape } from "./shapeList";

const files = import.meta.glob<string>("../../public/data/{,old-city/}*.json", { query: "?raw", import: "default", eager: true });
type RawCity = Parameters<typeof parseCity>[0];
const load = (folder: string): RawCity => Object.fromEntries(["base", "buildings", "lines", "areas", "edges", "street", "trees"].map((name) => [name, JSON.parse(files[`../../public/data/${folder}${name}.json`] ?? "null")])) as unknown as RawCity;
const center = parseCity(load("")), old = parseCity(load("old-city/"), center.treeMeshes), cities = [center, old].map((city) => ({ city, plan: planLandmarks(city) }));
const plain = new MeshStandardMaterial(), stones: StoneSet = { material: () => plain, all: [plain], setNight: () => undefined };
const triangles = (meshes: readonly Mesh[]): number => meshes.reduce((sum, { geometry }) => sum + (geometry.getIndex()?.count ?? 0) / 3, 0);
const cost = (shapes: readonly Shape[]): number => shapes.reduce((sum, shape) => sum + trianglesOf(shape), 0);

describe("domes on the old houses", () => {
  it("keeps to the limits that the roofs were ordered with", () => {
    for (const [wide, deep] of [[5, 5], [6, 11], [9, 8], [12, 7], [14, 14], [20, 12]]) for (let seed = 1; seed <= 40; seed++) for (const detail of ["low", "high"] as const) {
      const roof = buildOldRoof({ wide, deep, seed, detail });
      expect(check(roof, { triangles: detail === "low" ? 90 : 260, along: [0, wide], out: [0, deep], up: [-0.05, 3.2] })).toEqual([]);
      expect(roof).toEqual(buildOldRoof({ wide, deep, seed, detail }));
    }
  });

  it("stands every dome on its own roof, inside the walls of the Old City", () => {
    const finder = createDomeFinder();
    let count = 0;
    for (const { city } of cities) for (const building of city.buildings) {
      const domes = domesOf(building);
      if (!domes) continue;
      expect(isInOldCity(building.centre.x, building.centre.z)).toBe(true);
      expect(domes.stand.y).toBeCloseTo(building.ground + building.height, 5);
      for (const shape of domes.shapes) {
        if (shape.kind !== "turned") throw new Error("not a dome");
        const { x, z, along: [ax, az] } = domes.stand, [along, down] = shape.middle, cx = x + ax * along - az * down, cz = z + az * along + ax * down;
        for (let turn = 0; turn < 6.28; turn += 0.05) expect(isInside(building.ring, cx + Math.cos(turn) * shape.profile[0][0], cz + Math.sin(turn) * shape.profile[0][0])).toBe(true);
        expect(finder(building, cx, cz, 0)).toBe(true);
        // A stair head beside the dome keeps clear of it.
        expect(finder(building, cx + shape.profile[0][0] + 2.3, cz, 2.4)).toBe(true);
        count++;
      }
    }
    expect(count).toBeGreaterThan(900);
  });

  it("puts no dome into the wall of the city", () => {
    const [{ city, plan }] = cities, isReplaced = (index: number): boolean => plan.replaced.has(index), at = city.buildings.findIndex(({ id }) => id === "64a27175-0906-4891-a034-903d8d104642");
    const own = { ...city, buildings: city.buildings.map((building, index) => (index === at ? building : { ...building, height: 99 })) };
    expect(domesOf(city.buildings[at])).not.toBeNull();
    expect(createDomes(own, isReplaced, () => false, stones).children.length).toBeGreaterThan(0);
    expect(createDomes(own, isReplaced, plan.isStone, stones).children).toHaveLength(0);
  });

  it("stays cheap for a phone", () => {
    const all = cities.flatMap(({ city, plan }) => createDomes(city, (index) => plan.replaced.has(index), plan.isStone, stones).children as Mesh[]);
    expect(triangles(all)).toBeLessThan(75_000);
    expect(all.length).toBeLessThan(45);
  });
});

describe("the market streets", () => {
  const alleys = cities.flatMap(({ plan }) => plan.alleys);

  it("keeps to the limits that the alleys were ordered with, also in short pieces", () => {
    for (const length of [8, 12, 30, 60]) for (const wide of [2.8, 3, 4.5, 7]) for (const cover of ["open", "arches", "vault"] as const) for (let seed = 1; seed <= 6; seed++) for (const detail of ["low", "high"] as const) {
      const shapes = buildAlley({ length, wide, cover, seed, detail }), limit = Math.max(length, 12) * (detail === "low" ? 50 : 90);
      expect(check(shapes, { triangles: limit, along: [0, length], out: [-wide / 2 - 0.1, wide / 2 + 0.1], up: [0, 7.5] })).toEqual([]);
      // Nobody walks into a stall or bumps a head.
      for (const shape of shapes) {
        const corners = cornersOf(shape), out = corners.map((corner) => corner[2]);
        if (Math.min(...corners.map((corner) => corner[1])) < 2.4) expect(Math.min(...out) < WAY_M / 2 && Math.max(...out) > -WAY_M / 2).toBe(false);
      }
    }
  });

  it("fits every piece between the houses, and leaves the way free", () => {
    expect(alleys.length).toBeGreaterThan(7);
    for (const { city, plan } of cities) for (const { stand, length, wide } of plan.alleys) for (let at = 0.5; at < length; at += 1) {
      const x = stand.x + stand.along[0] * at, z = stand.z + stand.along[1] * at, nx = -stand.along[1], nz = stand.along[0];
      expect(plan.isStone(x, z, 0.3)).toBe(false);
      const near = city.buildings.filter(({ centre }) => Math.abs(centre.x - x) + Math.abs(centre.z - z) < 90);
      for (const side of [-1, 1]) expect(near.some(({ ring }) => isInside(ring, x + nx * side * (wide / 2 - 0.25), z + nz * side * (wide / 2 - 0.25)))).toBe(false);
    }
  });

  it("puts shops only where a house stands behind them, and leaves the side lanes open", () => {
    let shops = 0, lanes = 0;
    for (const { city, plan } of cities) for (const alley of plan.alleys) for (const side of [-1, 1] as const) {
      const { stand, length, wide, behind } = alley, spot = (at: number, out: number): [number, number] => [stand.x + stand.along[0] * at - stand.along[1] * side * out, stand.z + stand.along[1] * at + stand.along[0] * side * out];
      const signs = shapesOf(alley, "high").filter((shape) => shape.kind === "face" && shape.skin === "trim" && shape.corners.every((corner) => corner[1] > 2.4 && corner[2] * side > 0)).map((shape) => cornersOf(shape).map((corner) => corner[0]));
      for (let at = 0.5; at < length; at += 0.5) {
        const near = city.buildings.filter(({ centre }) => Math.abs(centre.x - stand.x) + Math.abs(centre.z - stand.z) < 110);
        const isHouse = [0.1, 0.4, 0.7, 1, 1.3, 1.6].some((back) => near.some(({ ring }) => isInside(ring, ...spot(at, wide / 2 + back))));
        const isShop = signs.some((along) => Math.min(...along) + 0.3 < at && at < Math.max(...along) - 0.3);
        if (isShop) { shops++; expect(isHouse).toBe(true); expect(plan.isStone(...spot(at, wide / 2 - 0.1), 0)).toBe(true); }
      }
      behind[side].forEach(({ gap }, at) => { if (gap > 1.3 && at > 0.5 && at < length - 0.5) { lanes++; expect(isStall(plan.alleys, ...spot(at, wide / 2 - 0.1), 0)).toBe(false); } });
    }
    expect(shops).toBeGreaterThan(100);
    expect(lanes).toBeGreaterThan(5);
  });

  it("leads the walking lines through the middle of every alley", () => {
    for (const { city, plan } of cities) {
      expect(plan.lines.length).toBe(city.lines.length);
      for (const index of new Set(plan.alleys.map(({ way }) => way.line))) {
        const { line, width } = plan.lines[index];
        expect(width).toBe(WAY_M);
        for (let i = 0; i + 3 < line.length; i += 2) {
          const [ax, az, bx, bz] = line.slice(i, i + 4), length = Math.hypot(bx - ax, bz - az), count = Math.ceil(length / 0.25);
          for (let n = 0; n <= count; n++) for (const side of [-0.36, 0, 0.36]) {
            const x = ax + ((bx - ax) * n) / count - ((bz - az) / length) * side * width, z = az + ((bz - az) * n) / count + ((bx - ax) / length) * side * width;
            // The outer lanes may graze the first stall where two pieces meet at an angle.
            if (length > 3 && (side === 0 || (n > 4 && n < count - 4))) expect(isStall(plan.alleys, x, z, 0.2)).toBe(false);
          }
        }
      }
    }
  });

  it("takes fences away where the shops stand, and keeps the rest", () => {
    for (const { city, plan } of cities) for (const { line } of city.street.walls) for (const part of outsideAlleys(line, plan.alleys)) {
      for (let i = 0; i < part.length; i += 2) expect(isInAlley(plan.alleys, part[i], part[i + 1])).toBe(false);
    }
    const all = (walls: readonly Float32Array[]): number => walls.reduce((sum, line) => { for (let i = 0; i + 3 < line.length; i += 2) sum += Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]); return sum; }, 0);
    const [{ city, plan }] = cities.slice(-1), lines = city.street.walls.map(({ line }) => line), left = all(lines.flatMap((line) => outsideAlleys(line, plan.alleys)));
    expect(left).toBeLessThan(all(lines) - 5);
    expect(left).toBeGreaterThan(all(lines) - 40);
  });

  it("hangs wires and rests arches on houses", () => {
    let wires = 0;
    for (const { city, plan } of cities) {
      const roofAt = createRoofFinder(city.buildings);
      for (const alley of plan.alleys) for (const shape of shapesOf(alley, "high")) {
        const corners = cornersOf(shape), out = corners.map((corner) => corner[2]), { stand } = alley;
        if (shape.kind !== "face" || shape.skin !== "metal" || Math.max(...out) - Math.min(...out) < alley.wide) continue;
        wires++;
        for (const end of [Math.min(...out), Math.max(...out)]) {
          const at = corners[0][0], x = stand.x + stand.along[0] * at - stand.along[1] * end, z = stand.z + stand.along[1] * at + stand.along[0] * end;
          expect(roofAt(x, z, 0.1) ?? -Infinity).toBeGreaterThan(groundAt(city.terrain, x, z) + corners[0][1] - 0.3);
        }
      }
    }
    expect(wires).toBeGreaterThan(2);
  });

  it("rests every roof of a street on houses or lintels", () => {
    let metres = 0;
    for (const { city, plan } of cities) {
      const roofAt = createRoofFinder(city.buildings);
      for (const alley of plan.alleys) for (const detail of ["low", "high"] as const) {
        const shapes = shapesOf(alley, detail), { stand } = alley;
        for (const roof of shapes) {
          if (roof.kind !== "vault") continue;
          for (let at = roof.from[0]; at <= roof.to[0]; at += 0.25) for (const side of [-1, 1]) {
            // A lintel stays 5 cm behind the end of the roof.
            const isHeld = [0.1, 0.25, 0.4].some((back) => {
              const out = side * (alley.wide / 2 + back), x = stand.x + stand.along[0] * at - stand.along[1] * out, z = stand.z + stand.along[1] * at + stand.along[0] * out;
              const isStone = shapes.some((shape) => shape.kind === "box" && shape.along[0] <= at + 0.06 && shape.along[1] >= at - 0.06 && shape.out[0] <= out && shape.out[1] >= out && shape.top >= roof.spring - 0.1 && shape.bottom < roof.spring);
              return isStone || (roofAt(x, z) ?? -Infinity) - groundAt(city.terrain, x, z) > 3.2;
            });
            expect(isHeld).toBe(true);
            metres++;
          }
        }
      }
    }
    expect(metres).toBeGreaterThan(400);
  });

  it("holds both ends of every lintel up, on a house or a pillar", () => {
    let ends = 0;
    for (const { city, plan } of cities) {
      const roofAt = createRoofFinder(city.buildings);
      for (const alley of plan.alleys) for (const detail of ["low", "high"] as const) {
        const { stand } = alley, boxes = shapesOf(alley, detail).flatMap((shape) => (shape.kind === "box" && shape.skin === "ashlar" ? [shape] : []));
        for (const lintel of boxes) {
          if (lintel.bottom < 3) continue;
          for (const [end, inward] of [[lintel.along[0], 1], [lintel.along[1], -1]]) {
            const isHeld = [0.1, 0.2, 0.3].every((far) => {
              const at = end + inward * far;
              if (boxes.some((box) => box.bottom === 0 && box.top > lintel.bottom && box.along[0] <= at && box.along[1] >= at && box.out[0] < lintel.out[1] && box.out[1] > lintel.out[0])) return true;
              return lintel.out.some((out) => { const x = stand.x + stand.along[0] * at - stand.along[1] * out, z = stand.z + stand.along[1] * at + stand.along[0] * out; return (roofAt(x, z) ?? -Infinity) - groundAt(city.terrain, x, z) > 3.1; });
            });
            expect(isHeld, `${city.lines[alley.way.line].name} ${alley.way.from.toFixed(1)} ${detail}: ${end.toFixed(2)}`).toBe(true);
            ends++;
          }
          expect(shapesOf(alley, detail).some((shape) => shape.kind === "face" && shape.facing[1] === -1 && shape.corners[0][0] === lintel.along[0] && shape.corners[0][1] === lintel.bottom)).toBe(true);
        }
      }
    }
    expect(ends).toBeGreaterThan(10);
  });

  it("closes the front of a roof along the same curve as the roof itself", () => {
    for (const { city, plan } of cities) for (const detail of ["low", "high"] as const) for (const alley of plan.alleys) {
      if (alley.cover !== "vault") continue;
      const roof = shapesOf(alley, detail).find((shape) => shape.kind === "vault");
      if (roof?.kind !== "vault") throw new Error("no roof");
      // The heights of the stones as the map draws them, above the street.
      const heights = new Set((createAlleys(city, [alley], stones, detail).children as Mesh[]).flatMap(({ geometry: { attributes: { position } } }) => Array.from({ length: position.count }, (_, i) => (position.getY(i) - groundAt(city.terrain, position.getX(i), position.getZ(i))).toFixed(2))));
      const front = shapesOf(alley, detail).filter((shape) => shape.kind === "face" && shape.skin === roof.skin && Math.abs(shape.facing[0]) === 1), lower = front.flatMap((shape) => cornersOf(shape).slice(0, 2).map(([, up]) => up + 0.05));
      expect(front).toHaveLength(VAULT_STEPS[detail] * 4);
      for (const up of lower) expect([-0.01, 0, 0.01].some((off) => heights.has((up + off).toFixed(2))), `${detail} ${up}`).toBe(true);
    }
  });

  it("lays no two stones in one plane where a roof ends", () => {
    for (const { plan } of cities) for (const alley of plan.alleys) for (const detail of ["low", "high"] as const) {
      const shapes = shapesOf(alley, detail), boxes = shapes.flatMap((shape) => (shape.kind === "box" && ["ashlar", "rough"].includes(shape.skin) && shape.top > 3.1 ? [shape] : []));
      const meet = ([a, b]: readonly [number, number], [c, d]: readonly [number, number]): boolean => Math.min(b, d) - Math.max(a, c) > 0.02;
      if (alley.cover === "vault") boxes.forEach((one, i) => boxes.slice(i + 1).forEach((two) => {
        const isSide = meet(one.out, two.out) && meet([one.bottom, one.top], [two.bottom, two.top]), isTop = meet(one.out, two.out) && meet(one.along, two.along);
        if (isSide) for (const k of [0, 1] as const) expect(Math.abs(one.along[k] - two.along[k]) < 0.005, "end").toBe(false);
        if (isTop) expect(Math.abs(one.top - two.top) < 0.005 && one.skin !== two.skin, "top").toBe(false);
      }));
      const fronts = shapes.filter((shape) => shape.kind === "face" && Math.abs(shape.facing[0]) === 1 && shape.skin !== "metal").map((shape) => cornersOf(shape)[0][0]);
      if (alley.cover === "vault") for (const at of fronts) for (const { along } of boxes) for (const end of along) expect(Math.abs(end - at)).toBeGreaterThan(0.01);
    }
  });

  it("follows the slope of the street", () => {
    for (const { city, plan } of cities) for (const mesh of createAlleys(city, plan.alleys, stones, "low").children as Mesh[]) {
      const { position } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i += 7) {
        const above = position.getY(i) - groundAt(city.terrain, position.getX(i), position.getZ(i));
        expect(above).toBeGreaterThan(-0.01);
        expect(above).toBeLessThan(7.5);
      }
    }
  });

  it("stays cheap for a phone", () => {
    expect(alleys.reduce((sum, alley) => sum + cost(shapesOf(alley, "low")), 0)).toBeLessThan(8_000);
  });
});

/** Looks at a building from 24 spots around it and returns the places where the first thing in sight is the back of a face. */
function holesIn(shapes: readonly Shape[], [middle, out]: readonly [number, number], [halfAlong, halfOut]: readonly [number, number], top: number, depth: (spot: readonly [number]) => number): string[] {
  const twoSided = new MeshStandardMaterial({ side: DoubleSide }), caster = new Raycaster(), origin = new Vector3(), goal = new Vector3(), seen: string[] = [];
  const mason = new Mason({ x: 0, y: 0, z: 0, along: [1, 0], side: 1 }, 6, () => 0.5);
  drawShapes(mason, shapes);
  const meshes = [...mason.build()].map(([, geometry]) => new Mesh(geometry, twoSided));
  for (const [far, up] of [[26, 1.7], [45, 30], [30, 75]]) for (let turn = 0; turn < 8; turn++) {
    origin.set(middle + Math.cos(turn * 0.785 + 0.2) * (far + halfAlong), up, out + Math.sin(turn * 0.785 + 0.2) * (far + halfOut));
    for (let along = middle - halfAlong + 0.4; along < middle + halfAlong; along += 1.93) for (let height = 0.4; height < top; height += height < 19 ? 1.13 : 2.7) {
      goal.set(along, height, depth([along]));
      caster.set(origin, goal.sub(origin).normalize());
      const hit = caster.intersectObjects(meshes, false)[0];
      if (hit?.face && hit.face.normal.dot(caster.ray.direction) > 0.02) seen.push(hit.point.toArray().map((value) => value.toFixed(1)).join(" "));
    }
  }
  return seen;
}

describe("the Hurva Synagogue", () => {
  const { city, plan } = cities[1], index = city.buildings.findIndex(({ id }) => id === "e68637c3-2631-45f4-b954-a45cfda76139"), { x: px, y: py, z: pz } = HURVA_PLACE;

  it("keeps to the limits that it was ordered with, and has no holes", () => {
    for (const [detail, most] of [["low", 5000], ["high", 12_000]] as const) {
      const shapes = buildHurva(detail);
      expect(check(shapes, { triangles: most, along: [-1, 37], out: [-1, 24], up: [-2, HURVA_TOP_M + 0.01] })).toEqual([]);
      expect(Math.max(...shapes.flatMap((shape) => cornersOf(shape).map(([, up]) => up)))).toBeCloseTo(HURVA_TOP_M, 1);
      // Railings are thin bars that show both sides.
      expect(holesIn(shapes.filter(({ skin }) => skin !== "metal"), [18, 11], [18, 11], 24, () => 11)).toEqual([]);
    }
  }, 30_000);

  it("shows its windows: no wall stands within a metre of them", () => {
    const mason = new Mason({ x: 0, y: 0, z: 0, along: [1, 0], side: 1 }, 6, () => 0.5), shapes = buildHurva("low"), caster = new Raycaster(), twoSided = new MeshStandardMaterial({ side: DoubleSide });
    drawShapes(mason, shapes);
    const meshes = [...mason.build()].filter(([skin]) => skin !== "metal").map(([skin, geometry]) => Object.assign(new Mesh(geometry, twoSided), { name: skin }));
    let count = 0;
    for (const shape of shapes) if (shape.kind === "wall") for (const { at, sill, tall, fill } of shape.openings ?? []) {
      if (fill !== "window") continue;
      const [[ax, ao], [bx, bo]] = [shape.from, shape.to], length = Math.hypot(bx - ax, bo - ao), [ux, uo] = [(bx - ax) / length, (bo - ao) / length], sign = (shape.outer[0] - ax) * -uo + (shape.outer[1] - ao) * ux > 0 ? 1 : -1;
      const spot = new Vector3(ax + ux * at - uo * sign, sill + tall / 2, ao + uo * at + ux * sign);
      caster.set(spot, new Vector3(uo * sign, 0, -ux * sign));
      expect(["glass", "lit"], spot.toArray().join(" ")).toContain(caster.intersectObjects(meshes, false)[0]?.object.name);
      count++;
    }
    expect(count).toBe(32);
    // The bottom of an opening may not lie in the plane of the paving, or the two flicker.
    const [terrace] = shapes, sills = shapes.flatMap((shape) => (shape.kind === "wall" ? (shape.openings ?? []).map(({ sill }) => sill) : []));
    if (terrace.kind !== "prism") throw new Error("not the terrace");
    for (const sill of sills) expect(Math.abs(sill - terrace.top)).toBeGreaterThan(0.03);
  });

  it("stands on its mapped outline and shows facts only", () => {
    const { ring } = city.buildings[index];
    expect(plan.replaced.get(index)).toBe("hurva");
    expect(plan.isCounted(index)).toBe(false);
    expect(plan.isStone(px + 18, pz + 11)).toBe(true);
    for (const shape of buildHurva("high")) for (const [along, up, out] of cornersOf(shape)) if (up > 4) expect(isInside(ring, px + along, pz + out)).toBe(true);
    for (let i = 0; i < ring.length; i += 2) { const ground = groundAt(city.terrain, ring[i], ring[i + 1]) - py; expect(ground).toBeGreaterThan(-2); expect(ground).toBeLessThan(2.5); }
  });
});

describe("the Church of the Redeemer", () => {
  const { city, plan } = cities[0], index = city.buildings.findIndex(({ name }) => name === "כנסית הגואל"), { x: px, y: py, z: pz } = REDEEMER_PLACE;

  it("keeps to the limits that it was ordered with", () => {
    for (const [detail, most] of [["low", 4000], ["high", 9000]] as const) {
      const shapes = buildRedeemer(detail);
      expect(check(shapes, { triangles: most, along: [-1, 42.5], out: [-1, 25.5], up: [-1.5, 70] })).toEqual([]);
      expect(Math.max(...shapes.flatMap((shape) => cornersOf(shape).map(([, up]) => up)))).toBeCloseTo(REDEEMER_TOP_M, 1);
      for (const [axis, sign] of [[0, -1], [0, 1], [1, -1], [1, 1]]) expect(shapes.some((shape) => shape.kind === "wall" && (shape.openings?.length ?? 0) > 0 && (shape.outer[axis] - shape.from[axis]) * sign > 0.1)).toBe(true);
    }
  });

  it("stands inside the mapped outlines of the church and its tower, on the ground", () => {
    expect(index).toBeGreaterThan(0);
    const { ring } = city.buildings[index], edge = (x: number, z: number): boolean => [-0.5, 0, 0.5].some((dx) => [-0.5, 0, 0.5].some((dz) => isInside(ring, x + dx, z + dz)));
    for (const [a0, a1, b0, b1] of REDEEMER_SOLID.slice(0, 2)) for (const along of [a0, (a0 + a1) / 2, a1]) for (const out of [b0, b1]) expect(edge(px + along, pz + out), `${along} ${out}`).toBe(true);
    for (const shape of buildRedeemer("high")) for (const [along, up, out] of cornersOf(shape)) if (up < 8) expect(isInside(ring, px + along, pz + out) || edge(px + along, pz + out) || (along < 0.3 && out > 12) || along > 34, `${along} ${out}`).toBe(true);
    for (const [along, out] of [[-1, 8], [-1, 15], [15, 4], [15, 20], [42, 12]]) expect(Math.abs(groundAt(city.terrain, px + along, pz + out) - py)).toBeLessThan(1.6);
  });

  it("has no holes: from no side does anyone see the back of a wall or roof", () => {
    for (const detail of ["low", "high"] as const) expect(holesIn(buildRedeemer(detail), [20.5, 12], [21, 13], 41, ([along]) => (along < 6 ? 15.7 : 12.1))).toEqual([]);
  }, 30_000);

  it("replaces both outlines, shows facts only, and is closed to people", () => {
    const own = [...plan.replaced].filter(([, name]) => name === "redeemer").map(([at]) => at);
    expect(own).toHaveLength(2);
    for (const at of own) { expect(plan.isCounted(at)).toBe(false); expect(plan.holyPlace.get(at)).toBe("redeemer"); }
    expect(plan.isStone(px + 3, pz + 15)).toBe(true);
    expect(plan.isStone(px + 15, pz + 12)).toBe(true);
    expect(plan.isStone(px - 1.2, pz + 10)).toBe(false);
  });
});
