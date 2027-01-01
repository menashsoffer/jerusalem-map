import { InstancedMesh, Matrix4, Mesh, Raycaster, Vector3, type Object3D, type WebGLRenderer } from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { AREAS, LOWEST_M, unionOf } from "../data/areas";
import { parseCity } from "../data/cityData";
import type * as Life from "../life/life";
import { createWorld, type World } from "./world";

/** Set, the cars and people of the next area cannot be built. */
let isLifeBroken: boolean | "traffic" = false;
vi.mock("../life/life", async (load) => {
  const real = await load<typeof Life>();
  return { ...real, createLife: (...all: Parameters<typeof Life.createLife>) => { if (isLifeBroken === true || (isLifeBroken && all[6]?.traffic)) throw new Error("No life"); return real.createLife(...all); } };
});

/** A canvas that takes every stroke and shows nothing. */
const fakeCanvas = (): unknown => {
  const canvas: Record<string, unknown> = { width: 1, height: 1 };
  const context: unknown = new Proxy({ canvas } as Record<string, unknown>, {
    get: (own, name: string) => name in own ? own[name] : (_x: number, _y: number, width = 1, height = 1) => ({ width: 10, addColorStop: () => undefined, data: new Uint8ClampedArray(Math.max(4, width * height * 4)) }),
    set: (own, name: string, value) => { own[name] = value; return true; },
  });
  canvas.getContext = () => context;
  return canvas;
};

const files = import.meta.glob<string>("../../public/data/**/*.json", { query: "?raw", import: "default", eager: true });
const read = (name: string): unknown => JSON.parse(files[`../../public/data/${name}.json`]);
const areaOf = (folder: string): ReturnType<typeof parseCity> =>
  parseCity({ ...Object.fromEntries(["base", "buildings", "lines", "areas", "edges", "street"].map((name) => [name, read(folder + name)])), trees: read("trees") } as unknown as Parameters<typeof parseCity>[0]);

const renderer = { domElement: { height: 800 }, shadowMap: {}, debug: {}, capabilities: { getMaxAnisotropy: () => 1 } } as unknown as WebGLRenderer;
const center = areaOf(""), oldCity = areaOf("old-city/");
let world: World;

const IN_OLD_CITY = new Vector3(1800, 770, 500), IN_CENTRE = new Vector3(-60, 800, 60), FAR_WEST = new Vector3(-4200, 800, 60);
const lookFrom = (place: Vector3): number => {
  world.camera.position.copy(place).add(new Vector3(0, 60, 40));
  world.camera.lookAt(place);
  world.camera.updateMatrixWorld(true);
  let frames = 0;
  do { world.tick(0, place); frames++; } while (world.isBuilding() && frames < 200);
  return frames;
};
/** The group of the second area. */
const group = (): Object3D => world.scene.children[world.scene.children.length - 1];
const meshes = (root: Object3D): Mesh[] => { const all: Mesh[] = []; root.traverse((item) => { if (item instanceof Mesh) all.push(item); }); return all; };

// Building a whole area takes seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

describe("the opening", () => {
  it("has the houses before the first picture and builds the rest between pictures", () => {
    vi.stubGlobal("document", { createElement: fakeCanvas });
    const fresh = createWorld(center, renderer, "low"), own = fresh.scene.children[fresh.scene.children.length - 1];
    const before = meshes(own).length;
    expect(before).toBeGreaterThan(5);
    expect(fresh.pickBuilding(new Raycaster(new Vector3(center.buildings[500].centre.x, 1200, center.buildings[500].centre.z), new Vector3(0, -1, 0)))).toBe(500);
    fresh.camera.position.copy(IN_CENTRE).add(new Vector3(0, 60, 40));
    expect(fresh.isBuilding()).toBe(true);
    let pictures = 0;
    const lifeOf = (): Object3D | undefined => meshes(own).find((mesh) => mesh instanceof InstancedMesh && mesh.castShadow && mesh.parent !== own.children[1])?.parent ?? undefined;
    let hasShadows = false;
    while (fresh.isBuilding() && pictures < 200) {
      renderer.shadowMap.needsUpdate = false;
      fresh.tick(0, IN_CENTRE);
      pictures++;
      if (pictures === 1) expect(meshes(own).length).toBe(before);
      if (renderer.shadowMap.needsUpdate && lifeOf()?.visible) hasShadows = true;
    }
    // The posts of the traffic lights appear with cars and people, so their shadows have to be drawn again then.
    expect(hasShadows).toBe(true);
    // One piece for each picture at the most, and then the traffic that is played before anyone sees it.
    expect(pictures).toBeGreaterThan(10);
    expect(pictures).toBeLessThan(200);
    expect(meshes(own).length).toBeGreaterThan(before + 20);
    expect(meshes(own).filter((mesh) => mesh instanceof InstancedMesh && mesh.parent?.visible).length).toBeGreaterThan(10);
  });
});

describe("what is switched on", () => {
  const OFF = { street: false, people: false, traffic: false, riders: false, buses: false };
  let own: World;
  const settle = (): void => { for (let i = 0; i < 300 && own.isBuilding(); i++) own.tick(0, IN_CENTRE); expect(own.isBuilding()).toBe(false); };
  /** Things that are drawn many times: trees, lamps, cars, people. */
  const things = (): InstancedMesh[] => meshes(own.scene).filter((mesh) => mesh instanceof InstancedMesh);
  beforeAll(() => {
    vi.stubGlobal("document", { createElement: fakeCanvas });
    own = createWorld(center, renderer, "low", undefined, undefined, OFF);
    own.camera.position.copy(IN_CENTRE).add(new Vector3(0, 60, 40));
    settle();
  }, 60_000);

  it("builds only that, and takes it away again", async () => {
    const bare = things().length;
    const street = own.setExtras({ ...OFF, street: true });
    settle();
    expect(await street).toEqual(new Set());
    const withStreet = things().length;
    expect(withStreet).toBeGreaterThan(bare + 5);
    const all = own.setExtras({ street: true, people: true, traffic: true, riders: true, buses: false });
    settle();
    expect((await all).size).toBe(0);
    expect(things().length).toBeGreaterThan(withStreet + 5);
    void own.setExtras(OFF);
    settle();
    expect(things()).toHaveLength(bare);
  });

  it("goes by the last wish when a switch changes in the middle", async () => {
    const bare = things().length, first = own.setExtras({ ...OFF, street: true, people: true });
    own.tick(0, IN_CENTRE);
    const last = own.setExtras(OFF);
    settle();
    expect([(await first).size, (await last).size]).toEqual([0, 0]);
    expect(things()).toHaveLength(bare);
  });

  it("says what could not be built, keeps the rest, and tries again", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    isLifeBroken = true;
    const wish = own.setExtras({ ...OFF, street: true, people: true });
    settle();
    isLifeBroken = false;
    expect([...await wish]).toEqual(["people"]);
    isLifeBroken = "traffic";
    const most = own.setExtras({ street: true, people: true, traffic: true, riders: true, buses: false });
    settle();
    isLifeBroken = false;
    // The people are there although the cars are not.
    expect([...await most].sort()).toEqual(["riders", "traffic"]);
    void own.setExtras({ ...OFF, street: true });
    settle();
    log.mockRestore();
    const withStreet = things().length, again = own.setExtras({ ...OFF, street: true, people: true });
    settle();
    expect((await again).size).toBe(0);
    expect(things().length).toBeGreaterThan(withStreet);
  });

  it("puts no empty tram at the origin of the map", async () => {
    const people = own.setExtras({ ...OFF, people: true });
    settle();
    await people;
    own.tick(0.1, IN_CENTRE);
    const matrix = new Matrix4(), stray = things().filter((mesh) => mesh.visible && Array.from({ length: mesh.count }, (_, i) => { mesh.getMatrixAt(i, matrix); return matrix.elements; }).some((m) => m[12] === 0 && m[13] === 0 && m[14] === 0));
    expect(stray).toEqual([]);
  });
});

describe("a map of two areas", () => {
  beforeAll(() => {
    vi.stubGlobal("document", { createElement: fakeCanvas });
    world = createWorld(center, renderer, "low", undefined, { rect: unionOf(AREAS.map(({ ground }) => ground)), lowest: LOWEST_M });
    lookFrom(FAR_WEST);
    world.addArea(oldCity);
  }, 60_000);

  it("leaves an area alone while the eye is far away", () => {
    lookFrom(FAR_WEST);
    expect(meshes(group())).toHaveLength(0);
  });

  it("stands the houses up first and adds the streets when one comes near", () => {
    expect(lookFrom(IN_CENTRE)).toBeGreaterThan(1);
    const standing = meshes(group()).length;
    expect(standing).toBeGreaterThan(5);
    lookFrom(IN_OLD_CITY);
    expect(meshes(group()).length).toBeGreaterThan(standing);
  });

  it("leaves far streets to the picture on the ground when seen from the pavement", () => {
    const shown = (): number => meshes(world.scene).filter(({ visible }) => visible).length;
    lookFrom(new Vector3(1290, 770, 500));
    const low = shown();
    world.camera.position.y = 1500;
    world.relight();
    world.tick(0, new Vector3(1290, 770, 500));
    expect(shown()).toBeGreaterThan(low + 20);
  });

  it("finds the house under a tap by its number on the whole map", () => {
    lookFrom(IN_OLD_CITY);
    const index = oldCity.buildings.findIndex(({ areaM2, holes, hip, centre }) => areaM2 > 300 && holes.length === 0 && !hip && centre.x > 1500), { centre } = oldCity.buildings[index];
    expect(world.pickBuilding(new Raycaster(new Vector3(centre.x, 1200, centre.z), new Vector3(0, -1, 0)))).toBe(center.buildings.length + index);
    const own = center.buildings[500].centre;
    expect(world.pickBuilding(new Raycaster(new Vector3(own.x, 1200, own.z), new Vector3(0, -1, 0)))).toBe(500);
  });

  it("colours the houses of both areas, also those that come later", () => {
    const asked = new Set<number>();
    world.paint((index) => { asked.add(index); return [1, 0, 0]; });
    expect(Math.max(...asked)).toBe(center.buildings.length + oldCity.buildings.length - 1);
    lookFrom(FAR_WEST);
    asked.clear();
    lookFrom(IN_OLD_CITY);
    expect(Math.max(...asked)).toBe(center.buildings.length + oldCity.buildings.length - 1);
    world.paint(null);
  });

  it("gives everything back on leaving, but not what the areas share", () => {
    lookFrom(IN_OLD_CITY);
    const own = meshes(group()), freed = new Set<unknown>(), shared = new Set(own.flatMap(({ material }) => material));
    for (const mesh of own) mesh.geometry.addEventListener("dispose", () => freed.add(mesh));
    for (const mesh of own) if (mesh instanceof InstancedMesh) mesh.addEventListener("dispose", () => freed.add(mesh));
    const inCentre = new Set(meshes(world.scene).filter((mesh) => !own.includes(mesh)).flatMap(({ material }) => material)), lost: unknown[] = [];
    for (const material of shared) if (inCentre.has(material)) material.addEventListener("dispose", () => lost.push(material.name || material.type));
    lookFrom(FAR_WEST);
    expect(own.filter((mesh) => !freed.has(mesh))).toEqual([]);
    expect(lost).toEqual([]);
    expect(meshes(group())).toHaveLength(0);
  });

  it("goes on with the rest when an area cannot be built", () => {
    lookFrom(IN_CENTRE);
    // From here the centre stays near while the second area is put away.
    lookFrom(new Vector3(-1700, 800, 60));
    expect(meshes(group())).toHaveLength(0);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) });
    expect(lookFrom(IN_CENTRE)).toBeLessThan(200);
    expect(log).toHaveBeenCalledTimes(1);
    expect(world.pickBuilding(new Raycaster(new Vector3(center.buildings[500].centre.x, 1200, center.buildings[500].centre.z), new Vector3(0, -1, 0)))).toBe(500);
    log.mockRestore();
  });
});
