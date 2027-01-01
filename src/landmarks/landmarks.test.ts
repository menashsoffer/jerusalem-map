import { Box3, MeshStandardMaterial, Raycaster, Vector3, type BufferGeometry, type Mesh } from "three";
import { describe, expect, it } from "vitest";
import { parseCity } from "../data/cityData";
import { createRoofFinder } from "../data/roofs";
import { planGroundFloor } from "../scene/groundFloor";
import { densify } from "../scene/streets";
import { groundAt } from "../scene/terrain";
import { cityNames } from "../app/names";
import { streetView } from "../app/streetView";
import { LANDMARKS } from "./facts";
import { createLandmarks, freeParking, KING_DAVID_PLACE, KNESSET_PLACE, planLandmarks, SYNAGOGUE_PLACE, TRINITY_PLACE, YMCA_PLACE } from "./landmarks";
import { TOWERS } from "./holyTrinity";
import { Mason } from "./mason";
import type { StoneSet } from "./stones";
import { TOWER_M } from "./ymca";

const files = import.meta.glob<string>("../../public/data/*.json", { query: "?raw", import: "default", eager: true });
const read = (name: string): unknown => JSON.parse(files[`../../public/data/${name}.json`]);
const city = parseCity(Object.fromEntries(["base", "buildings", "lines", "areas", "edges", "street", "trees"].map((name) => [name, read(name)])) as unknown as Parameters<typeof parseCity>[0]);
const plain = new MeshStandardMaterial(), tint = new MeshStandardMaterial();
const stones: StoneSet = { material: () => plain, all: [plain], setNight: () => undefined };
const plan = planLandmarks(city), layer = createLandmarks(city, plan, stones, () => tint, "high"), phone = createLandmarks(city, plan, stones, () => tint, "low");
const meshes = (from = layer): Mesh<BufferGeometry>[] => from.group.children as Mesh<BufferGeometry>[];
const trianglesOf = (from: typeof layer): number => meshes(from).reduce((sum, { geometry }) => sum + (geometry.getIndex()?.count ?? 0) / 3, 0);
/** The highest and lowest drawn points within a rectangle around a spot. */
const levelsNear = (x: number, z: number, reach: number): { low: number; high: number } => {
  let low = Infinity, high = -Infinity;
  for (const { geometry } of meshes()) {
    const position = geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getX(i) - x) > reach || Math.abs(position.getZ(i) - z) > reach) continue;
      low = Math.min(low, position.getY(i));
      high = Math.max(high, position.getY(i));
    }
  }
  return { low, high };
};
const from = (x: number, y: number, z: number, to: readonly [number, number, number]): Raycaster => {
  const eye = new Vector3(x, y, z);
  return new Raycaster(eye, new Vector3(...to).sub(eye).normalize());
};

/** Whether a spot lies inside a ring, counted by the sides that a line to the east crosses. */
const isWithin = (ring: readonly (readonly [number, number])[], x: number, z: number): boolean =>
  ring.filter(([ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; return az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax); }).length % 2 === 1;

describe("the places of the landmarks", () => {
  it("finds every outline that a landmark replaces in the data", () => {
    const names = [...plan.replaced.values()];
    expect(names.filter((name) => name === "ymca")).toHaveLength(3);
    expect(names.filter((name) => name === "kingDavid")).toHaveLength(2);
    expect(names.filter((name) => name === "citadel")).toHaveLength(1);
    // The rest stand in the area of the Old City, see eastern.test.ts.
    for (const { name } of plan.places) expect(LANDMARKS[name].title).not.toBe("");
    expect(plan.cypresses).toHaveLength(12);
  });

  it("covers the mapped outlines within three metres", () => {
    for (const [index, name] of plan.replaced) {
      if (name !== "ymca" && name !== "kingDavid" || plan.cleared.has(index)) continue;
      const { ring } = city.buildings[index], box = new Box3();
      for (let i = 0; i < ring.length; i += 2) box.expandByPoint(new Vector3(ring[i], 0, ring[i + 1]));
      const drawn = new Box3(), centre = city.buildings[index].centre;
      for (const { geometry } of meshes()) {
        geometry.computeBoundingBox();
        const own = geometry.boundingBox;
        const middle = own?.getCenter(new Vector3());
        if (own && middle && Math.hypot(middle.x - centre.x, middle.z - centre.z) < 30) drawn.union(own);
      }
      expect(Math.abs(drawn.min.z - box.min.z)).toBeLessThan(3);
      expect(Math.abs(drawn.max.z - box.max.z)).toBeLessThan(3);
    }
  });
});

describe("the heights of the landmarks", () => {
  it("gives the YMCA tower its 152 feet above the entrance", () => {
    expect(TOWER_M).toBeCloseTo(152 * 0.3048, 1);
    expect(levelsNear(YMCA_PLACE.x, YMCA_PLACE.z, 6).high - YMCA_PLACE.y).toBeCloseTo(TOWER_M, 1);
  });

  it("ends the King David at its measured 34 metres, apart from the machines on its roof", () => {
    const { high } = levelsNear(KING_DAVID_PLACE.x, KING_DAVID_PLACE.z, 4);
    expect(high - KING_DAVID_PLACE.y).toBeGreaterThan(33.5);
    expect(high - KING_DAVID_PLACE.y).toBeLessThan(35);
  });

  it("keeps the wall of the Old City at 12 metres above the ground outside, on average", () => {
    const heights: number[] = [], down = new Vector3(0, -1, 0);
    for (const { kind, line } of city.street.walls) {
      if (kind !== "city_wall" || line.length < 20) continue;
      for (let i = 0; i + 3 < line.length; i += 2) {
        const dx = line[i + 2] - line[i], dz = line[i + 3] - line[i + 1], length = Math.hypot(dx, dz);
        // Towers and gates are higher; the plain stretches between them are longer than this.
        if (length < 24) continue;
        for (let at = 6; at < length - 6; at += 6) {
          const x = line[i] + (dx * at) / length, z = line[i + 1] + (dz * at) / length;
          if (plan.places.some((place) => Math.hypot(place.x - x, place.z - z) < 45)) continue;
          // The battlements stand 0.7 m deep behind the outer face. Several looks, because there are gaps between them.
          const tops = [0, 0.7, 1.4, 2.1].map((shift) => new Raycaster(new Vector3(x + (dx * shift) / length + (dz / length) * 0.35, 900, z + (dz * shift) / length - (dx / length) * 0.35), down).intersectObject(layer.group, true)[0]?.point.y ?? -Infinity);
          heights.push(Math.max(...tops) - groundAt(city.terrain, x - (dz / length) * 2, z + (dx / length) * 2));
        }
      }
    }
    expect(heights.length).toBeGreaterThan(60);
    const mean = heights.reduce((sum, height) => sum + height, 0) / heights.length;
    expect(mean).toBeGreaterThan(11);
    expect(mean).toBeLessThan(13);
  });
});

describe("the shapes", () => {
  it("turns every triangle to the side its normal points to", () => {
    for (const { geometry } of meshes()) {
      const position = geometry.getAttribute("position"), normal = geometry.getAttribute("normal"), index = geometry.getIndex();
      const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
      let wrong = 0;
      for (let i = 0; i < (index?.count ?? 0); i += 3) {
        const [p, q, r] = [0, 1, 2].map((k) => index?.getX(i + k) ?? 0);
        a.fromBufferAttribute(position, p); b.fromBufferAttribute(position, q); c.fromBufferAttribute(position, r);
        n.fromBufferAttribute(normal, p);
        if (b.sub(a).cross(c.sub(a)).dot(n) < -1e-3) wrong += 1;
        if (![n.x, n.y, n.z, a.x, a.y, a.z].every(Number.isFinite)) wrong += 1;
      }
      expect(wrong).toBe(0);
    }
  });

  it("cuts openings through a wall", () => {
    const mason = new Mason({ x: 0, y: 0, z: 0, along: [1, 0], side: 1 }, 8, () => 0.5);
    mason.wall("ashlar", [1, 1, 1], [0, 0], [10, 0], [5, 5], 0, 6, [{ at: 5, sill: 0, wide: 2, tall: 3, fill: "none" }]);
    let area = 0;
    const geometry = mason.build().get("ashlar"), index = geometry?.getIndex(), position = geometry?.getAttribute("position");
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    if (!index || !position) throw new Error("No wall");
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i)); b.fromBufferAttribute(position, index.getX(i + 1)); c.fromBufferAttribute(position, index.getX(i + 2));
      area += b.sub(a).cross(c.sub(a)).length() / 2;
    }
    expect(area).toBeCloseTo(10 * 6 - 2 * 3, 3);
  });

  it("stays small enough for a phone", () => {
    // All of them together. No picture holds more than two or three.
    expect(trianglesOf(phone)).toBeLessThan(149_000);
    expect(trianglesOf(layer)).toBeLessThan(252_000);
    expect(meshes(phone).length).toBeLessThan(85);
  });
});

describe("walking and tapping", () => {
  const roofAt = createRoofFinder(city.buildings.filter((_, index) => !plan.open.has(index)));
  const isBlocked = (x: number, z: number): boolean => roofAt(x, z, 0.35) !== null || plan.isStone(x, z, 0.35);
  const STEP = 0.4;
  /** Walks on a fine grid from one spot to another without leaving `reach` metres around the start. */
  const leads = (from: readonly [number, number], to: readonly [number, number], reach: number, isShut: (x: number, z: number) => boolean = () => false): boolean => {
    const seen = new Set(["0/0"]), queue: [number, number][] = [[0, 0]];
    for (const [column, row] of queue) {
      if (Math.hypot(from[0] + column * STEP - to[0], from[1] + row * STEP - to[1]) < 1) return true;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c = column + dc, r = row + dr, key = `${c}/${r}`, x = from[0] + c * STEP, z = from[1] + r * STEP;
        if (seen.has(key) || Math.hypot(c, r) * STEP > reach || isBlocked(x, z) || isShut(x, z)) continue;
        seen.add(key);
        queue.push([c, r]);
      }
    }
    return false;
  };
  const shut = (gate: { x: number; z: number }, reach = 4.5) => (x: number, z: number): boolean => Math.hypot(x - gate.x, z - gate.z) < reach;
  const at = (name: string): { x: number; z: number } => plan.places.find((place) => place.name === name) ?? { x: 0, z: 0 };

  it("stops people at the wall and lets them through the gates", () => {
    // A stretch of the southern wall far from any gate.
    const line = city.street.walls.find(({ kind, line: points }) => kind === "city_wall" && points.length > 20 && points[1] > 600)?.line ?? new Float32Array();
    const at = line.findIndex((value, i) => i % 2 === 1 && value > 900) - 1;
    const middle = [(line[at] + line[at + 2]) / 2, (line[at + 1] + line[at + 3]) / 2];
    expect([-2, -1, 0, 1, 2].some((shift) => plan.isStone(middle[0] + shift, middle[1], 0.4))).toBe(true);
    expect(plan.isStone(middle[0] - 12, middle[1], 0.4)).toBe(false);
  });

  it("leads on foot through the New Gate, Zion Gate and the tower of Jaffa Gate", () => {
    expect(leads([866, 400], [874, 420], 24)).toBe(true);
    expect(leads([866, 400], [874, 420], 24, shut(at("newGate")))).toBe(false);
    const zion = at("zionGate");
    expect(leads([zion.x - 2, zion.z + 6], [zion.x + 2, zion.z - 7], 22)).toBe(true);
    expect(leads([zion.x - 2, zion.z + 6], [zion.x + 2, zion.z - 7], 22, shut(zion))).toBe(false);
    // The tower of Jaffa Gate has two doors. With one shut, the other leads to its own side only.
    const room = [1001.8, 710.3] as const, street = [993, 702] as const, square = [1011, 703] as const, reach = 12;
    const outerDoor = shut({ ...at("jaffaGate") }, 2.2), innerDoor = shut({ x: 1005.7, z: 707.8 }, 2.2), both = (x: number, z: number): boolean => outerDoor(x, z) || innerDoor(x, z);
    expect(leads(room, street, reach, innerDoor)).toBe(true);
    expect(leads(room, square, reach, outerDoor)).toBe(true);
    expect(leads(room, street, reach, both)).toBe(false);
    expect(leads(room, square, reach, both)).toBe(false);
  });

  it("keeps people off the slope below the citadel, and from walking in under it", () => {
    for (const [x, z] of [[1003.6, 770], [999.2, 790], [996.3, 810], [1010, 826], [1026, 827.5]]) expect(plan.isStone(x, z, 0.4)).toBe(true);
    expect(leads([985, 800], [1004, 812], 60)).toBe(false);
    expect(leads([1018, 835], [1004, 812], 60)).toBe(false);
  });

  /** Above eye level. A balcony may hang higher than this over the pavement. */
  const HEAD_ROOM_M = 3;
  it("lets nobody walk in under the YMCA or the King David", () => {
    const open = (x: number, z: number): boolean => roofAt(x, z, 0.55) === null && !plan.isStone(x, z, 0.55);
    // The forecourt is open, and the door of the tower is not a way in.
    expect(open(446, 963.5)).toBe(true);
    expect(open(438, 963.2)).toBe(false);
    const under: string[] = [], up = new Vector3(0, 1, 0);
    for (let x = 395; x < 565; x += 2) for (let z = 905; z < 1020; z += 2) {
      if (!open(x, z)) continue;
      const hit = layer.pick(new Raycaster(new Vector3(x, groundAt(city.terrain, x, z) + 1, z), up));
      if (hit && hit.distance < HEAD_ROOM_M) under.push(`${x}/${z}/${hit.distance.toFixed(1)}`);
    }
    expect(under).toEqual([]);
  }, 30_000);

  it("lets nobody into the towers of the city wall or in under the slope of the citadel", () => {
    const open = (x: number, z: number): boolean => roofAt(x, z, 0.55) === null && !plan.isStone(x, z, 0.55), up = new Vector3(0, 1, 0), under: string[] = [];
    for (const [minX, maxX, minZ, maxZ] of [[1185, 1222, 178, 215], [1010, 1040, 935, 955], [1010, 1035, 1050, 1115], [1078, 1100, 296, 318], [832, 850, 518, 540], [985, 1036, 725, 835]]) {
      for (let x = minX; x < maxX; x += 1.3) for (let z = minZ; z < maxZ; z += 1.3) {
        if (!open(x, z)) continue;
        const hit = layer.pick(new Raycaster(new Vector3(x, groundAt(city.terrain, x, z) + 0.3, z), up));
        // The way through the tower of Jaffa Gate has a ceiling of its own.
        if (hit && Math.hypot(x - 1001.8, z - 710.3) > 14) under.push(`${x.toFixed(1)}/${z.toFixed(1)}/${hit.distance.toFixed(1)}`);
      }
    }
    expect(under).toEqual([]);
  }, 60_000);

  it("finds a place to stand outside the stone near every landmark", () => {
    const isTaken = (x: number, z: number, margin?: number): boolean => roofAt(x, z, margin) !== null || plan.isStone(x, z, margin);
    for (const place of cityNames(city, plan)) {
      const { eye } = streetView(city, isTaken, place);
      expect(isTaken(eye.x, eye.z, 0.55), place.text).toBe(false);
    }
  });

  it("leaves room in the New Gate for a car each way, and no parked car in the wall", () => {
    const gate = plan.places.find(({ name }) => name === "newGate");
    if (!gate) throw new Error("No gate");
    // Measured in the middle of the wall, which is 2.5 m thick; the mapped line is its outer face. The narrowest direction is along the wall.
    const inside = Math.hypot(874 - gate.x, 420 - gate.z), cx = gate.x + ((874 - gate.x) / inside) * 1.25, cz = gate.z + ((420 - gate.z) / inside) * 1.25;
    let narrowest = Infinity;
    for (let angle = 0; angle < Math.PI; angle += Math.PI / 36) {
      let open = 0;
      for (const sign of [-1, 1]) for (let away = 0; away < 9 && !plan.isStone(cx + Math.cos(angle) * away * sign, cz + Math.sin(angle) * away * sign); away += 0.05) open += 0.05;
      narrowest = Math.min(narrowest, open);
    }
    expect(narrowest).toBeGreaterThan(5.9);
    expect(narrowest).toBeLessThan(7);
    const parked = freeParking(city, plan);
    expect(parked.length).toBeLessThan(city.street.parked.length);
    expect(parked.every(({ x, z }) => !plan.isStone(x, z, 0.9))).toBe(true);
  });

  it("closes the ledges of the YMCA tower and draws no floor twice", () => {
    const { x, y, z } = YMCA_PLACE, middle = [x + 3 * 0.9957, z - 3 * 0.0922], corner = [new Vector3(), new Vector3(), new Vector3()];
    /** Area of everything within the tower that lies flat and faces up at one height. */
    const floorAt = (up: number): number => {
      let area = 0;
      for (const { geometry } of meshes()) {
        const position = geometry.getAttribute("position"), index = geometry.getIndex();
        for (let i = 0; i < (index?.count ?? 0); i += 3) {
          corner.forEach((spot, k) => spot.fromBufferAttribute(position, index?.getX(i + k) ?? 0));
          if (!corner.every((spot) => Math.abs(spot.y - y - up) < 0.01 && Math.hypot(spot.x - middle[0], spot.z - middle[1]) < 6)) continue;
          area += Math.max(0, corner[1].clone().sub(corner[0]).cross(corner[2].clone().sub(corner[0])).y) / 2;
        }
      }
      return area;
    };
    expect(floorAt(12)).toBeGreaterThan(40);
    expect(floorAt(24)).toBeGreaterThan(40);
    // About 48 m2 of gallery and the tops of four piers. Two floors at one height flicker.
    expect(floorAt(35.8)).toBeGreaterThan(40);
    expect(floorAt(35.8)).toBeLessThan(65);
  });

  it("leaves no end of the wall open, so that nobody sees through it", () => {
    // The northern wall ends beside Jaffa Gate. Looks along the wall into its end, from low to high.
    const line = city.street.walls.find(({ kind, line: points }) => kind === "city_wall" && points.length > 20 && points[1] < 600)?.line ?? new Float32Array();
    const n = line.length, end = [line[n - 2], line[n - 1]], before = [line[n - 4], line[n - 3]], length = Math.hypot(end[0] - before[0], end[1] - before[1]);
    const [ux, uz] = [(end[0] - before[0]) / length, (end[1] - before[1]) / length], ground = groundAt(city.terrain, end[0], end[1]);
    for (let up = 0.5; up < 9; up += 0.5) {
      for (const deep of [0.4, 1.2, 2.1]) {
        const x = end[0] + uz * deep, z = end[1] - ux * deep, eye = new Vector3(x + ux * 0.8, ground + up, z + uz * 0.8);
        const hit = new Raycaster(eye, new Vector3(-ux, 0, -uz), 0, 3).intersectObject(layer.group, true)[0];
        expect(hit).toBeDefined();
      }
    }
  });

  it("opens the card of the building, or of the gate", () => {
    const { x, y, z } = YMCA_PLACE;
    const tower = layer.pick(from(x + 80, y + 30, z, [x, y + 25, z]));
    expect(tower?.name).toBe("ymca");
    expect(city.buildings[tower?.building ?? -1]?.name).toBe("ימקא");
    const gate = plan.places.find(({ name }) => name === "newGate");
    if (!gate) throw new Error("No gate");
    const above = gate.y - 8;
    expect(layer.pick(from(gate.x - 30, above, gate.z - 20, [gate.x, above, gate.z]))?.name).toBe("newGate");
    expect(layer.pick(from(0, 900, 0, [0, 0, 0]))).toBeNull();
  });

  it("colours only the buildings for a layer, and brings the stone back", () => {
    layer.paint(() => [1, 0, 0]);
    expect(meshes().some(({ material }) => [material].flat().includes(tint))).toBe(true);
    layer.paint(null);
    expect(meshes().every(({ material }) => [material].flat().every((one) => one === plain))).toBe(true);
  });
});

describe("the four landmarks of the second round", () => {
  const roofAt = createRoofFinder(city.buildings.filter((_, index) => !plan.open.has(index)));
  const isShut = (x: number, z: number, margin = 0.35): boolean => roofAt(x, z, margin) !== null || plan.isStone(x, z, margin);
  const { market } = plan;
  if (!market) throw new Error("No market");
  /** From plan metres of a landmark to the city. */
  const spot = ({ x, z, along: [ax, az], side }: typeof TRINITY_PLACE, along: number, out: number): [number, number] => [x + ax * along - az * side * out, z + az * along + ax * side * out];
  const drawnTop = (x: number, z: number): number => new Raycaster(new Vector3(x, 1000, z), new Vector3(0, -1, 0)).intersectObject(layer.group, true)[0]?.point.y ?? -Infinity;

  it("keeps the heights that were measured in the photos", () => {
    const [cx, cz] = spot(TRINITY_PLACE, 29.6, 0), [kx, kz] = spot(KNESSET_PLACE, -27, 0.2), [sx, sz] = spot(SYNAGOGUE_PLACE, 6, 1.2);
    expect(levelsNear(cx, cz, 3).high - TRINITY_PLACE.y).toBeCloseTo(27.3, 1);
    for (const [a0, a1, b0, b1] of TOWERS) expect(levelsNear(...spot(TRINITY_PLACE, (a0 + a1) / 2, (b0 + b1) / 2), 1).high - TRINITY_PLACE.y).toBeCloseTo(23.2, 1);
    expect(drawnTop(kx, kz) - KNESSET_PLACE.y).toBeGreaterThan(11);
    expect(drawnTop(kx, kz) - KNESSET_PLACE.y).toBeLessThan(11.6);
    expect(drawnTop(sx, sz) - SYNAGOGUE_PLACE.y).toBeCloseTo(29, 1);
  });

  it("stands every one of them on its mapped outline", () => {
    for (const name of ["holyTrinity", "knesset", "greatSynagogue"] as const) {
      const index = [...plan.replaced].find(([, owner]) => owner === name)?.[0] ?? -1, { ring } = city.buildings[index];
      // Two metres inside the mapped line, all the way round, there is a roof and not the ground.
      const { x: mx, z: mz } = city.buildings[index].centre;
      let missing = 0, looks = 0;
      for (let i = 0; i < ring.length; i += 2) {
        const next = (i + 2) % ring.length;
        for (const share of [0.1, 0.5, 0.9]) {
          const x = ring[i] + (ring[next] - ring[i]) * share, z = ring[i + 1] + (ring[next + 1] - ring[i + 1]) * share, away = Math.hypot(mx - x, mz - z), px = x + ((mx - x) / away) * 2.2, pz = z + ((mz - z) / away) * 2.2;
          looks += 1;
          if (drawnTop(px, pz) < groundAt(city.terrain, px, pz) + 0.5) missing += 1;
        }
      }
      expect(missing / looks, name).toBeLessThan(0.05);
    }
  });

  it("paves exactly the ground inside the outline of the market", () => {
    const { xz, index } = market.paving, outline = city.buildings[[...plan.replaced].find(([, name]) => name === "market")?.[0] ?? -1].areaM2;
    let area = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index[i + k] * 2), twice = (xz[b] - xz[a]) * (xz[c + 1] - xz[a + 1]) - (xz[b + 1] - xz[a + 1]) * (xz[c] - xz[a]);
      // All of them face up: with z to the south, that is a negative turn.
      expect(twice).toBeLessThanOrEqual(1e-3);
      area -= twice / 2;
    }
    expect(Math.abs(area - outline)).toBeLessThan(outline * 0.01);
  });

  it("lets people walk along every alley of the market, and into no house", () => {
    const named = market.alleys.filter(({ name }) => name && ["עץ חיים", "האפרסק", "השזיף", "השקד", "התפוח", "אליהו בנאי", "התות", "החרוב"].includes(name));
    expect(named).toHaveLength(8);
    for (const { name, points } of named) {
      for (let i = 0; i + 1 < points.length; i++) {
        const [a, b] = [points[i], points[i + 1]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let at = 0; at <= length; at += 0.5) expect(isShut(a[0] + ((b[0] - a[0]) * at) / length, a[1] + ((b[1] - a[1]) * at) / length), `${name} ${i}/${at}`).toBe(false);
      }
    }
    for (const { ring } of market.houses) {
      const [x, z] = [0, 1].map((k) => ring.reduce((sum, corner) => sum + corner[k], 0) / ring.length);
      expect(isShut(x, z)).toBe(true);
    }
  });

  it("keeps awnings, beams and roofs above the heads of the people in the alleys", () => {
    const low: string[] = [], up = new Vector3(0, 1, 0);
    const stalls = meshes().filter(({ geometry }) => { geometry.computeBoundingSphere(); const centre = geometry.boundingSphere?.center; return centre && Math.hypot(centre.x + 410, centre.z + 200) < 60; });
    for (let z = -290; z < -110; z += 3.1) for (let x = -436; x < -372; x += 1.3) {
      if (isShut(x, z)) continue;
      const hit = new Raycaster(new Vector3(x, groundAt(city.terrain, x, z) + 0.3, z), up, 0, 2).intersectObjects(stalls, false)[0];
      if (hit) low.push(`${x.toFixed(1)}/${z.toFixed(1)}/${hit.distance.toFixed(1)}`);
    }
    expect(low).toEqual([]);
  }, 30_000);

  it("keeps walkers of the market between its stalls", () => {
    const widthOf = (name: string, lines: typeof city.lines): number => lines.find((line) => line.name === name && line.kind === "walk")?.width ?? 0;
    expect(widthOf("עץ חיים", city.lines)).toBe(7);
    expect(widthOf("עץ חיים", plan.lines)).toBeLessThan(3.5);
    expect(plan.lines).toHaveLength(city.lines.length);
    expect(plan.lines.filter((line, i) => line !== city.lines[i]).length).toBeLessThan(20);
    // Jaffa Road only passes by, and stays wide.
    const passing = city.lines.map((line, i) => [line, plan.lines[i]] as const).filter(([{ name }]) => name === "דרך יפו" || name === "יפו");
    expect(passing.length).toBeGreaterThan(0);
    for (const [before, after] of passing) expect(after.width).toBe(before.width);
  });

  it("opens the card of the landmark, also from its wings", () => {
    const [cx, cz] = spot(TRINITY_PLACE, 29.6, 0), down = new Vector3(0, -1, 0);
    expect(layer.pick(new Raycaster(new Vector3(cx, 900, cz), down))?.name).toBe("holyTrinity");
    const hall = city.buildings.findIndex(({ name }) => name === "משכן הכנסת");
    expect(layer.pick(new Raycaster(new Vector3(-1020, 900, 720), down))).toMatchObject({ name: "knesset", building: hall });
    expect(layer.pick(new Raycaster(new Vector3(-1090, 900, 700), down))).toMatchObject({ name: "knesset", building: hall });
    expect(layer.pick(new Raycaster(new Vector3(-420, 900, -200), down))?.name).toBe("market");
  });

  it("leaves out the stalls when they are far away", () => {
    const seen = (): number => meshes(phone).filter(({ visible }) => visible).length, all = meshes(phone).length;
    phone.follow({ x: 900, z: 800 });
    expect(seen()).toBe(all - 2);
    phone.follow({ x: -410, z: -200 });
    expect(seen()).toBe(all);
  });

  it("draws a landmark in fewer pieces from far away, and loses no triangle of it", () => {
    const fresh = createLandmarks(city, plan, stones, () => tint, "low"), whole = meshes(fresh).filter(({ geometry }) => geometry.groups.length > 0), pieces = (): number => whole.reduce((sum, { geometry }) => sum + geometry.groups.length, 0);
    const isWhole = (): boolean => whole.every(({ geometry, material }) => geometry.groups.reduce((sum, part) => sum + part.count, 0) === geometry.getIndex()?.count && geometry.groups.every(({ start, materialIndex }, i) => [material].flat()[materialIndex ?? -1] !== undefined && start === geometry.groups.slice(0, i).reduce((sum, part) => sum + part.count, 0)));
    const [near, isNearWhole] = [pieces(), isWhole()];
    fresh.follow({ x: 5000, z: 5000 });
    expect(isNearWhole && isWhole()).toBe(true);
    expect(pieces()).toBeLessThan(near - 15);
    expect(pieces()).toBeLessThanOrEqual(whole.length * 3);
    // A layer on the map must not paint the windows of a far landmark.
    const glass = new MeshStandardMaterial(), colour = new MeshStandardMaterial(), away = createLandmarks(city, plan, { ...stones, material: (skin) => (skin === "glass" ? glass : plain) }, () => colour, "low");
    const area = (): number => meshes(away).reduce((sum, { geometry, material }) => sum + geometry.groups.filter(({ materialIndex }) => [material].flat()[materialIndex ?? 0] === glass).reduce((all, { count }) => all + count, 0), 0), all = area();
    away.follow({ x: 5000, z: 5000 });
    expect(area()).toBe(0);
    away.paint(() => [1, 0, 0]);
    const kept = area();
    away.follow({ x: 6000, z: 6000 });
    expect([kept > 0, area() === kept, kept <= all]).toEqual([true, true, true]);
    // Only the ones around the viewer go back to all their materials.
    fresh.follow({ x: 430, z: 900 });
    expect(pieces()).toBeGreaterThan(whole.length * 3 - 10);
    expect(pieces()).toBeLessThan(near);
  });

  it("keeps the roof of the covered street off the tram and the road, and its posts out of everybody's way", () => {
    const track = city.street.rails.flatMap((line) => Array.from(densify(line, 1.5)).flatMap((value, i, all) => (i % 2 ? [] : [[value, all[i + 1]] as const]))).filter(([x, z]) => x > -450 && x < -350 && z < -250), zs = market.frames.map(({ z }) => z);
    expect(track.length).toBeGreaterThan(20);
    expect(market.frames.length).toBeGreaterThan(45);
    for (const { x, z, ux, uz } of market.frames) for (const side of [-3.3, 0, 3.3]) {
      for (const [tx, tz] of track) if (Math.hypot(tx - x + uz * side, tz - z - ux * side) < 3) throw new Error(`Roof over the tram at ${x}/${z}`);
    }
    // The outline of the market ends at the pavements of Jaffa Road and Agrippas.
    expect(Math.min(...zs)).toBeGreaterThan(-298);
    expect(Math.max(...zs)).toBeLessThan(-98);
    expect(market.posts.length).toBeGreaterThan(5);
    for (const [x, z] of market.posts) {
      expect(plan.isStone(x, z)).toBe(true);
      expect(market.houses.some(({ ring }) => isWithin(ring, x, z)), `post at ${x}/${z}`).toBe(false);
    }
  });

  it("lists the ground that stands outside the mapped outlines", () => {
    const solid = (placing: typeof TRINITY_PLACE, along: number, out: number): boolean => plan.isStone(...spot(placing, along, out), 0.1);
    // The side apses of the church, the porch, the low wall and the lamps of the synagogue, the flagpoles and the cut corner of the Knesset.
    for (const [placing, along, out] of [[TRINITY_PLACE, 29.6, 13.5], [TRINITY_PLACE, 29.6, -13.5], [SYNAGOGUE_PLACE, 6.7, 1.5], [SYNAGOGUE_PLACE, -4, 0.8], [SYNAGOGUE_PLACE, 8, 8], [SYNAGOGUE_PLACE, -7.2, 8], [KNESSET_PLACE, -2, -14.6], [KNESSET_PLACE, 32, 1]] as const) {
      expect(solid(placing, along, out), `${along}/${out}`).toBe(true);
    }
    expect(solid(SYNAGOGUE_PLACE, 4, 8)).toBe(false);
  });

  it("lets nobody look through the tower of the synagogue, or in under the hall of the Knesset", () => {
    for (let up = 17.5; up < 21.8; up += 0.4) for (const along of [4.3, 5.6, 6.75, 8, 9.2]) {
      const [x, z] = spot(SYNAGOGUE_PLACE, along, -6), [tx, tz] = spot(SYNAGOGUE_PLACE, along, 0), eye = new Vector3(x, SYNAGOGUE_PLACE.y + up, z);
      const hit = new Raycaster(eye, new Vector3(tx, eye.y, tz).sub(eye).normalize(), 0, 5).intersectObject(layer.group, true)[0];
      expect(hit, `${along}/${up}`).toBeDefined();
    }
    // From above and behind, down into the tower.
    for (const along of [4.3, 6.75, 9.2]) for (const reach of [-2.5, -5, -8, -12]) {
      const [x, z] = spot(SYNAGOGUE_PLACE, 6.75, -16), [tx, tz] = spot(SYNAGOGUE_PLACE, along, reach), eye = new Vector3(x, SYNAGOGUE_PLACE.y + 21.5, z);
      const hit = new Raycaster(eye, new Vector3(tx, SYNAGOGUE_PLACE.y + 18, tz).sub(eye).normalize()).intersectObject(layer.group, true)[0];
      expect(hit?.point.y ?? 0, `${along}/${reach}`).toBeGreaterThan(SYNAGOGUE_PLACE.y + 17);
    }
    for (let along = -26; along < 32; along += 4) {
      const [x, z] = spot(KNESSET_PLACE, along, -3), [tx, tz] = spot(KNESSET_PLACE, along, 5), eye = new Vector3(x, KNESSET_PLACE.y - 0.025, z);
      expect(new Raycaster(eye, new Vector3(tx, eye.y, tz).sub(eye).normalize(), 0, 4.4).intersectObject(layer.group, true)[0], `${along}`).toBeDefined();
    }
  });

  it("draws the sills of the Knesset doors above the plinth", () => {
    for (const along of [3.2, 9.2, 15.2]) {
      const [x, z] = spot(KNESSET_PLACE, along, 4.3), eye = new Vector3(x, KNESSET_PLACE.y + 1, z);
      const [sill, below] = new Raycaster(eye, new Vector3(0, -1, 0), 0, 2).intersectObject(layer.group, true);
      expect(sill.point.y - (below?.point.y ?? -Infinity), `${along}`).toBeGreaterThan(0.02);
    }
  });

  it("keeps the shops across the covered street", () => {
    const across = city.buildings.findIndex(({ id }) => id === "ae57b8f0-d867-4368-8de5-6e464da23dad"), ground = planGroundFloor(city, { isReplaced: (index) => plan.replaced.has(index), isStone: plan.isStone });
    expect(ground.units.filter(({ building }) => building === across).length).toBeGreaterThan(8);
  });
});
