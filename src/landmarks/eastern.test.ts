import { MeshStandardMaterial, Raycaster, Vector3, type BufferGeometry, type Mesh } from "three";
import { describe, expect, it } from "vitest";
import { parseCity } from "../data/cityData";
import { isInside } from "../data/geometry";
import { groundAt } from "../scene/terrain";
import { FACTS_ONLY, LANDMARKS } from "./facts";
import { AQSA_PLACE, createLandmarks, planLandmarks, ROCK_PLACE } from "./landmarks";
import { SEPULCHRE_PLACE } from "./holySepulchre";
import type { StoneSet } from "./stones";
import { isNearEdge } from "./oldCityGround";
import { planMount } from "./templeMount";
import { plain as plainText } from "../ui/search";
import { courses, WALL_ABOVE_PLAZA_M } from "./westernWall";

const files = import.meta.glob<string>("../../public/data/{,old-city/}*.json", { query: "?raw", import: "default", eager: true });
type RawCity = Parameters<typeof parseCity>[0];
const load = (folder: string): RawCity => Object.fromEntries(["base", "buildings", "lines", "areas", "edges", "street", "trees"].map((name) => [name, JSON.parse(files[`../../public/data/${folder}${name}.json`] ?? "null")])) as unknown as RawCity;
const center = parseCity(load("")), old = parseCity(load("old-city/"), center.treeMeshes);
const plain = new MeshStandardMaterial(), stones: StoneSet = { material: () => plain, all: [plain], setNight: () => undefined };
const plan = planLandmarks(old), layer = createLandmarks(old, plan, stones, () => plain, "high"), phone = createLandmarks(old, plan, stones, () => plain, "low"), western = planLandmarks(center);
const meshes = (from = layer): Mesh<BufferGeometry>[] => from.group.children as Mesh<BufferGeometry>[];
const mount = planMount(old.terrain);
const down = (x: number, z: number): number => new Raycaster(new Vector3(x, 900, z), new Vector3(0, -1, 0)).intersectObject(layer.group, true)[0]?.point.y ?? -Infinity;
const look = (from: readonly [number, number, number], to: readonly [number, number, number]): Raycaster => { const eye = new Vector3(...from); return new Raycaster(eye, new Vector3(...to).sub(eye).normalize()); };

describe("the Old City's landmarks", () => {
  it("knows each landmark in one of the two areas, and none in both", () => {
    const names = [...western.places, ...plan.places].map(({ name }) => name);
    expect(names.sort()).toEqual(Object.keys(LANDMARKS).sort());
  });

  it("goes on with the wall where the other area ends", () => {
    // Behind the eastern tower of Damascus Gate, and at the bend of the southern wall.
    for (const [x, z] of [[1292.2, 127.8], [1298.6, 1116.7]]) {
      expect(western.isStone(x, z, 0.3) || plan.isStone(x, z, 0.3)).toBe(true);
      expect(plan.isStone(x, z, 1)).toBe(true);
      expect(western.isStone(x, z, 1)).toBe(true);
    }
  });

  it("leaves the gates open, and the walled-up one closed", () => {
    // From outside to inside, through the middle of each gate.
    const walks = { dungGate: [[1628.6, 914], [1625.7, 897]], lionsGate: [[1901, 236.2], [1883, 239.6]], herodsGate: [[1575.8, -10], [1582.6, 15]], goldenGate: [[1925, 445.5], [1912, 447.5]] } as const;
    for (const [name, [[ax, az], [bx, bz]]] of Object.entries(walks)) {
      const isFree = Array.from({ length: 60 }, (_, i) => plan.isStone(ax + ((bx - ax) * i) / 59, az + ((bz - az) * i) / 59, 0.3)).every((isStone) => !isStone);
      expect(isFree, name).toBe(name !== "goldenGate");
      const y = groundAt(old.terrain, ax, az) + 1.5, hit = look([ax, y, az], [bx, Math.max(y, groundAt(old.terrain, bx, bz) + 1.5), bz]).intersectObject(layer.group, true)[0];
      if (name === "goldenGate") expect(hit?.distance, name).toBeLessThan(13);
      else expect(hit?.distance ?? Infinity, name).toBeGreaterThan(Math.hypot(bx - ax, bz - az) - 1);
    }
  });

  it("opens the card of each landmark", () => {
    const eyes = { domeOfTheRock: [[1733, 860, 700], [1733, 770, 552]], alAqsa: [[1757, 760, 640], [1757, 752, 715]], westernWall: [[1610, 730, 706], [1650, 732, 703]], templeMount: [[1690, 760, 800], [1700, 744.6, 590]], lionsGate: [[1915, 733, 233], [1892, 737, 244]] } as const;
    for (const [name, [from, to]] of Object.entries(eyes)) expect(layer.pick(look(from, to))?.name, name).toBe(name);
    for (const name of FACTS_ONLY) expect(name in LANDMARKS).toBe(true);
    expect(layer.pick(look(...(eyes.domeOfTheRock)))?.building).toBeNull();
  });
});

describe("the level ground of the Temple Mount", () => {
  it("holds the esplanade, the platform and the plaza at their levels", () => {
    expect(groundAt(old.terrain, 1757, 690)).toBe(741);
    expect(groundAt(old.terrain, 1733, 552)).toBe(744.5);
    expect(groundAt(old.terrain, 1620, 710)).toBeCloseTo(723.4, 3);
    // Halfway down the southern stairs.
    expect(groundAt(old.terrain, 1747.4, 619)).toBeGreaterThan(742.3);
    expect(groundAt(old.terrain, 1747.4, 619)).toBeLessThan(743.2);
  });

  it("leaves no ground above the esplanade beside its walls", () => {
    if (!mount) throw new Error("no mount");
    for (const line of mount.walls) line.forEach(([x, z]) => {
      for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) expect(groundAt(old.terrain, x + dx, z + dz)).toBeLessThanOrEqual(mount.mount.level + 0.001);
    });
  });

  it("stops people at the edge of the platform but not on the stairs", () => {
    for (let z = 608; z < 624; z += 0.4) expect(plan.isStone(1746.8, z, 0.3)).toBe(false);
    expect(plan.isStone(1712, 618.5, 0.5) || plan.isStone(1712, 617, 0.5)).toBe(true);
  });
});

describe("what an independent check found", () => {
  it("stands every stretch of the outer wall on the ground", () => {
    const lines = old.street.walls.filter(({ kind, line }) => kind === "city_wall" && line.length > 40).map(({ line }) => line);
    expect(lines.length).toBeGreaterThan(1);
    const floating: string[] = [], gates = [...plan.places, ...western.places].filter(({ name }) => name.endsWith("Gate") && name !== "goldenGate");
    for (const line of lines) for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax, az, bx, bz] = line.slice(i, i + 4), length = Math.hypot(bx - ax, bz - az);
      const x = (ax + bx) / 2, z = (az + bz) / 2;
      // Gates are open, and Damascus Gate is drawn with the other area.
      if (length < 5 || gates.some((gate) => Math.hypot(gate.x - x, gate.z - z) < 24)) continue;
      const out = [(bz - az) / length, -(bx - ax) / length];
      // From both sides, close to the lower ground: the wall is there on the side that is lower.
      const sides = [1, -1].map((sign) => ({ sign, y: groundAt(old.terrain, x + out[0] * 6 * sign, z + out[1] * 6 * sign) })).sort((p, q) => p.y - q.y), [{ sign, y }] = sides;
      const hit = look([x + out[0] * 6 * sign, y + 0.8, z + out[1] * 6 * sign], [x, y + 0.8, z]).intersectObject(layer.group, true)[0];
      if (!hit || hit.distance > 10) floating.push(`${x.toFixed(0)},${z.toFixed(0)}`);
    }
    expect(floating).toEqual([]);
  });

  it("clears the towers of the wall and the gatehouse out of the ordinary houses of both areas", () => {
    for (const id of ["93df5800-4147-46da-b71d-771de90ab989", "af780460-ed58-4d2f-9445-2e8a2e8d12af", "420cae3e-c8e8-4d5b-b19f-08c79afbe016", "63db93cf-d489-49c7-b5a7-a6b53a3b9154"]) {
      const index = center.buildings.findIndex((building) => building.id === id);
      expect(index, id).toBeGreaterThanOrEqual(0);
      expect(western.cleared.has(index), id).toBe(true);
    }
  });

  it("leaves no ordinary house standing across the wall", () => {
    for (const [city, own] of [[center, western], [old, plan]] as const) {
      const across = new Map<string, number>();
      for (const { kind, line } of city.street.walls) if (kind === "city_wall") for (let i = 0; i + 3 < line.length; i += 2) {
        const [ax, az, bx, bz] = line.slice(i, i + 4), length = Math.hypot(bx - ax, bz - az);
        for (let at = 0.5; at < length; at += 1) {
          const x = ax + ((bx - ax) * at) / length, z = az + ((bz - az) * at) / length;
          // Old schools lean on the walls of the Temple Mount from outside, and their upper storeys stand on them.
          const onMount = mount && [...mount.walls, mount.prayer].some((path) => path.slice(1).some((b, k) => isNearEdge(path[k], b, x, z, 4)));
          city.buildings.forEach(({ id, centre, ring }, index) => {
            if (own.replaced.has(index) || Math.abs(centre.x - x) + Math.abs(centre.z - z) > 90) return;
            // On both sides of the line at once, or through the whole thickness of the wall.
            const [ox, oz] = [((bz - az) / length) * 1.2, (-(bx - ax) / length) * 1.2];
            if (isInside(ring, x + ox, z + oz) && isInside(ring, x - ox, z - oz) || !onMount && ([0.15, 2.6].every((deep) => isInside(ring, x + (ox / 1.2) * deep, z + (oz / 1.2) * deep)) || [0.15, 2.6].every((deep) => isInside(ring, x - (ox / 1.2) * deep, z - (oz / 1.2) * deep)))) across.set(id, (across.get(id) ?? 0) + 1);
          });
        }
      }
      expect([...across].filter(([, metres]) => metres > 6)).toEqual([]);
    }
  });

  it("keeps the ground of the mount behind its eastern wall", () => {
    const line = old.street.walls.filter(({ kind }) => kind === "city_wall").map(({ line: all }) => all).find((all) => all.length === 18 && all.some((x) => Math.abs(x - 1947.2) < 0.1));
    if (!line || !mount) throw new Error("no eastern wall");
    for (let i = 2; i + 3 < line.length - 2; i += 2) for (let share = 0.05; share < 1; share += 0.1) {
      const [ax, az, bx, bz] = line.slice(i, i + 4), length = Math.hypot(bx - ax, bz - az), side = bz < az ? 1 : -1;
      if (length < 5) continue;
      const x = ax + (bx - ax) * share - ((bz - az) / length) * 0.05 * side, z = az + (bz - az) * share + ((bx - ax) / length) * 0.05 * side;
      expect(isInside(mount.mount.ring, x, z), `${x.toFixed(1)},${z.toFixed(1)}`).toBe(false);
    }
  });

  it("lets nobody step off the side of the stairs", () => {
    if (!mount) throw new Error("no mount");
    const falls: string[] = [];
    for (const { ring } of mount.stairs) {
      const xs = [0, 2, 4, 6].map((i) => ring[i]), zs = [1, 3, 5, 7].map((i) => ring[i]);
      for (let x = Math.min(...xs) - 3; x < Math.max(...xs) + 3; x += 0.25) for (let z = Math.min(...zs) - 3; z < Math.max(...zs) + 3; z += 0.25) for (const [dx, dz] of [[0.25, 0], [0, 0.25]]) {
        if (Math.abs(groundAt(old.terrain, x, z) - groundAt(old.terrain, x + dx, z + dz)) > 0.6 && !plan.isStone(x, z, 0.3) && !plan.isStone(x + dx, z + dz, 0.3)) falls.push(`${x.toFixed(1)},${z.toFixed(1)}`);
      }
      // One can still walk up the middle.
      for (let share = 0.05; share < 1; share += 0.05) expect(plan.isStone((ring[0] + ring[2]) / 2 * (1 - share) + (ring[4] + ring[6]) / 2 * share, (ring[1] + ring[3]) / 2 * (1 - share) + (ring[5] + ring[7]) / 2 * share, 0.3)).toBe(false);
    }
    expect(falls).toEqual([]);
  });

  it("invents no numbers for the holy places", () => {
    if (!mount) throw new Error("no mount");
    old.buildings.forEach(({ centre }, index) => { if (isInside(mount.mount.ring, centre.x, centre.z)) expect(plan.isCounted(index)).toBe(false); });
    expect(old.buildings.filter((_, index) => plan.isCounted(index)).length).toBeGreaterThan(2000);
    for (const [index, name] of western.replaced) if (name === "holySepulchre") expect(western.isCounted(index)).toBe(false);
  });

  it("leaves no crack between the platform and its stairs", () => {
    if (!mount) throw new Error("no mount");
    for (const { ring } of mount.stairs) for (let share = 0.1; share < 0.95; share += 0.04) {
      // Down the stairs from under the platform, a centimetre at a time.
      const [ax, az, bx, bz, cx, cz, dx, dz] = ring, from = [ax + (bx - ax) * share, az + (bz - az) * share], to = [dx + (cx - dx) * share, dz + (cz - dz) * share], count = 740;
      let last = groundAt(old.terrain, from[0], from[1]);
      for (let i = 1; i < count; i++) {
        const next = groundAt(old.terrain, from[0] + ((to[0] - from[0]) * i) / count, from[1] + ((to[1] - from[1]) * i) / count);
        expect(Math.abs(next - last), `${from.map(Math.round)}`).toBeLessThan(0.1);
        last = next;
      }
    }
  });

  it("paves nothing over the steps, nor from one level to another", () => {
    if (!mount) throw new Error("no mount");
    const covered: string[] = [];
    for (const [name, blocks] of Object.entries(old.street.surfaces)) for (const { xz, index } of blocks) for (let i = 0; i < index.length; i += 3) {
      const corners = [0, 1, 2].map((k) => [xz[index[i + k] * 2], xz[index[i + k] * 2 + 1]] as const), x = corners.reduce((sum, [at]) => sum + at, 0) / 3, z = corners.reduce((sum, [, at]) => sum + at, 0) / 3;
      if (!isInside(mount.mount.ring, x, z)) continue;
      const levels = corners.map((spot) => groundAt(old.terrain, ...spot)), onSteps = mount.stairs.some(({ ring }) => isInside(ring, x, z)) && !isInside(mount.platform.ring, x, z);
      if (onSteps || Math.max(...levels) - Math.min(...levels) > 1) covered.push(`${name} ${x.toFixed(0)},${z.toFixed(0)}`);
    }
    expect(covered).toEqual([]);
  });

  it("follows the slope beside Dung Gate", () => {
    const tops = Array.from({ length: 12 }, (_, i) => i * 14 - 80).map((along) => down(1627.2 + along, 905.9 - along * 0.14)).filter(Number.isFinite);
    expect(new Set(tops.map((top) => Math.round(top))).size).toBeGreaterThan(3);
  });

  it("finds a name however its words are joined", () => {
    for (const typed of ["אל אקצא", "אל-אקצא", "אלאקצא"]) expect(plainText(LANDMARKS.alAqsa.title)).toContain(plainText(typed));
  });
});

describe("sizes", () => {
  it("counts 28 courses in the 19 metres of the Western Wall", () => {
    const all = courses();
    expect(all).toHaveLength(28);
    expect(all[27].top).toBeCloseTo(WALL_ABOVE_PLAZA_M, 6);
    expect(down(1650.9, 705)).toBeCloseTo(723.4 + 19, 1);
  });

  it("keeps the measured heights of the Dome of the Rock", () => {
    // The top of the gilded shell, beside its finial, and the parapet of the eight walls.
    expect(down(ROCK_PLACE.x + 1.2, ROCK_PLACE.z) - ROCK_PLACE.y).toBeGreaterThan(33);
    expect(down(ROCK_PLACE.x + 1.2, ROCK_PLACE.z) - ROCK_PLACE.y).toBeLessThan(34.6);
    expect(down(1757.2, 547.7) - ROCK_PLACE.y).toBeCloseTo(12.4, 0);
  });

  it("covers the mapped outlines of the great buildings", () => {
    for (const [name, place] of [["domeOfTheRock", ROCK_PLACE], ["alAqsa", AQSA_PLACE]] as const) {
      const index = [...plan.replaced].find(([, owner]) => owner === name)?.[0] ?? -1, { ring } = old.buildings[index];
      // Just inside the outline, beside the middle of each longer side, something stands on the ground.
      for (let i = 0; i < ring.length; i += 2) {
        const [ax, az, bx, bz] = [ring[i], ring[i + 1], ring[(i + 2) % ring.length], ring[(i + 3) % ring.length]], length = Math.hypot(bx - ax, bz - az);
        if (length < 3) continue;
        const sides = [1, -1].map((sign) => [(ax + bx) / 2 - ((bz - az) / length) * sign, (az + bz) / 2 + ((bx - ax) / length) * sign] as const), spot = sides.find(([x, z]) => isInside(ring, x, z)) ?? sides[0];
        expect(down(...spot), `${name} ${i}`).toBeGreaterThan(place.y + 2);
      }
    }
    expect(SEPULCHRE_PLACE.y).toBeCloseTo(groundAt(center.terrain, 1211, 530), -1);
  });

  it("stays small enough for a phone", () => {
    const count = (from: typeof layer): number => meshes(from).reduce((sum, { geometry }) => sum + (geometry.getIndex()?.count ?? 0) / 3, 0);
    expect(count(phone)).toBeLessThan(90_000);
    expect(count(layer)).toBeLessThan(180_000);
    expect(meshes(phone).length).toBeLessThan(70);
  });
});
