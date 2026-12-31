import { CanvasTexture, Group, InstancedMesh, Mesh, MeshStandardMaterial, SRGBColorSpace, Texture, type Material, type Object3D, type Vector3 } from "three";
import type { City } from "../data/cityData";
import { createRoofFinder } from "../data/roofs";
import { createLandmarks, freeParking, planLandmarks, type LandmarkLayer, type LandmarkPlan } from "../landmarks/landmarks";
import type { StoneSet } from "../landmarks/stones";
import type { Guests } from "../life/guests";
import { createLife, type Life } from "../life/life";
import { createBuildings, type BuildingLayer, type Rgb } from "./buildings";
import { createRoofDetails } from "./details";
import { planGroundFloor, shopLights, type GroundFloor } from "./groundFloor";
import { paintGround } from "./groundPaint";
import { createLightRail, createPlatformFinder } from "./lightRail";
import { newContext } from "./paintKit";
import { createPavementLife } from "./pavementLife";
import { createProps } from "./props";
import type { Scatter } from "./scatter";
import type { FacadeSet } from "./stoneFacade";
import { createStreets, createTracks } from "./streets";
import { createStreetPlates } from "./streetPlates";
import type { Surroundings } from "./surroundings";
import { groundAt, terrainGeometry, terrainSize } from "./terrain";
import { createTrees } from "./trees";
import { createWalls } from "./walls";
import { coveredUpTo, isInAlley } from "../oldcity/alleys";
import { createAlleys, createDomes } from "../oldcity/layers";
import { createDomeFinder } from "../oldcity/roofs";
import { createWallThings } from "./wallThings";

/** What all areas share, so that a second area costs no more pictures and no more shaders. */
export interface Kit {
  quality: "high" | "low";
  surroundings: Surroundings;
  facades: FacadeSet;
  stones: StoneSet;
  /** One material for all small things, see parts.ts. */
  objects: MeshStandardMaterial;
  /** Windows of buses and trams with people behind them. */
  vehicleGlass: MeshStandardMaterial;
}

/** `away`: only its data is here. `standing`: ground, buildings and landmarks. `near`: also streets, trees, cars and people. */
export const STAGES = ["away", "standing", "near"] as const;
export type Stage = (typeof STAGES)[number];

export interface District {
  readonly city: City;
  readonly plan: LandmarkPlan;
  /** The number that its first building has on the whole map. */
  readonly first: number;
  readonly group: Group;
  readonly stage: Stage;
  readonly standing: { buildings: BuildingLayer; landmarks: LandmarkLayer } | null;
  readonly life: Life | null;
  /** One step up, in pieces short enough to draw a picture between them. */
  rise(): Generator<void, void>;
  /** One step down. Gives back the memory. */
  fall(): void;
  /** Chooses what is drawn of the small things. */
  look(eye: Vector3, looking: Vector3, reachShare: number): void;
  showWallThings(isShown: boolean): void;
  paint(colourOf: ((index: number) => Rgb) | null): void;
}

/** Side of the picture of the ground, in pixels for each metre. */
const GROUND_PX_M = { high: 1.57, low: 0.78 };
/** Beyond this, plus a share of the height of the eye, the picture on the ground stands in for the streets: from the pavement, houses hide them anyway. */
const STREETS_M = { high: 1100, low: 600 }, STREETS_FOR_HEIGHT = 5;
const MOST_PX = { high: 4096, low: 2048 };

function dispose(root: Object3D, shared: ReadonlySet<Material>): void {
  root.traverse((item) => {
    const { geometry, material } = item as Partial<Mesh>;
    if (item instanceof InstancedMesh) item.dispose();
    geometry?.dispose();
    for (const own of material ? [material].flat() : []) {
      if (shared.has(own)) continue;
      for (const value of Object.values(own)) if (value instanceof Texture) value.dispose();
      own.dispose();
    }
  });
  root.clear();
}

export function createDistrict(city: City, first: number, kit: Kit, guests?: Guests): District {
  const { quality, surroundings, facades, stones, objects, vehicleGlass } = kit;
  const shared = new Set<Material>([objects, vehicleGlass, ...stones.all, ...facades.walls, facades.plain, facades.shopfront, facades.signs, facades.flatRoof, facades.redTileRoof]);
  const plan = planLandmarks(city), isReplaced = (index: number): boolean => plan.replaced.has(index);
  const group = new Group(), low = new Group(), high = new Group();
  group.add(low, high);
  let stage: Stage = "away", groundFloor: GroundFloor | null = null, standing: District["standing"] = null, life: Life | null = null;
  let streets: readonly { mesh: Object3D; x: number; z: number; radius: number }[] = [];
  let scatters: readonly Scatter[] = [], wallThings: readonly Scatter[] = [], hasWallThings = true;
  /** Colours of the layer that is on, for buildings that come later. */
  let domes: Object3D | null = null;
  let colours: ((index: number) => Rgb) | null = null;

  const createGround = (): Mesh => {
    const { width, depth } = terrainSize(city.terrain), size = Math.min(MOST_PX[quality], Math.max(512, 2 ** Math.round(Math.log2(Math.max(width, depth) * GROUND_PX_M[quality]))));
    const context = newContext(size);
    paintGround(city, context, size);
    const texture = new CanvasTexture(context.canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    const earth = new MeshStandardMaterial({ map: texture, roughness: 1 });
    surroundings.apply(earth, { grain: true });
    const ground = new Mesh(terrainGeometry(city.terrain), earth);
    ground.receiveShadow = true;
    return ground;
  };

  function* stand(): Generator<void, void> {
    const open = city.buildings.filter((_, index) => !plan.open.has(index));
    groundFloor = planGroundFloor(city, { isReplaced, isStone: plan.isStone });
    yield;
    surroundings.fill({ ...city, buildings: open }, shopLights(groundFloor));
    yield;
    const ground = createGround();
    yield;
    const landmarks = createLandmarks(city, plan, stones, () => {
      const material = new MeshStandardMaterial({ roughness: 1 });
      surroundings.apply(material);
      return material;
    }, quality);
    yield;
    const buildings = createBuildings(city.buildings, groundFloor, facades, quality, isReplaced);
    standing = { buildings, landmarks };
    if (colours) paint(colours);
    yield;
    domes = createDomes(city, isReplaced, plan.isStone, stones);
    domes.visible = colours === null;
    low.add(ground, buildings.group, landmarks.group, domes);
    stage = "standing";
  }

  function* approach(): Generator<void, void> {
    const floor = groundFloor ?? planGroundFloor(city, { isReplaced, isStone: plan.isStone }), { surfaces } = city.street;
    const paved: City = plan.market ? { ...city, street: { ...city.street, surfaces: { ...surfaces, stone: [...surfaces.stone, plan.market.paving] } } } : city;
    // Water heaters belong on ordinary buildings only. Whatever goes by the number of a building needs the whole list instead.
    const ordinary: City = { ...city, buildings: city.buildings.filter((_, index) => !isReplaced(index)) };
    const roofAt = createRoofFinder(city.buildings.filter((_, index) => !plan.open.has(index)));
    /** Things and people keep out of houses and landmarks. */
    const isTaken = (x: number, z: number): number | null => roofAt(x, z) ?? (plan.isStone(x, z, 0.4) ? Infinity : null);
    const platformAt = createPlatformFinder(city);
    const parts: Object3D[] = [];
    const paving = createStreets(paved, surroundings, quality);
    parts.push(paving);
    yield;
    parts.push(createTracks(city, surroundings), createLightRail(city, surroundings), createWalls(city, facades.plain, plan.alleys));
    yield;
    parts.push(createStreetPlates(city, floor, surroundings, quality), createAlleys(city, plan.alleys, stones, quality));
    yield;
    const onWalls = createWallThings(city, floor, objects, quality, isReplaced, (x, z) => coveredUpTo(plan.alleys, x, z));
    yield;
    const others = [...createTrees(city, surroundings, quality, plan.cypresses)];
    yield;
    others.push(...createProps({ ...city, street: { ...city.street, parked: freeParking(city, plan), lamps: city.street.lamps.filter(({ x, z }) => !isInAlley(plan.alleys, x, z)) } }, objects, quality));
    yield;
    others.push(...createRoofDetails(ordinary, objects, quality, createDomeFinder()));
    yield;
    others.push(...createPavementLife(city, floor, (x, z) => isTaken(x, z) ?? platformAt(x, z), objects, quality));
    yield;
    life = createLife({ ...city, lines: plan.lines }, isTaken, objects, vehicleGlass, quality, guests);
    const blocks: { mesh: Object3D; x: number; z: number; radius: number }[] = [];
    paving.traverse((mesh) => {
      if (!(mesh instanceof Mesh)) return;
      mesh.geometry.computeBoundingSphere();
      const { center, radius } = mesh.geometry.boundingSphere!;
      blocks.push({ mesh, x: center.x, z: center.z, radius });
    });
    streets = blocks;
    wallThings = onWalls;
    scatters = [...others, ...onWalls];
    high.add(...parts, life.group, ...scatters.flatMap(({ meshes }) => meshes));
    showWallThings(hasWallThings);
    stage = "near";
  }

  const showWallThings = (isShown: boolean): void => {
    hasWallThings = isShown;
    for (const mesh of wallThings.flatMap(({ meshes }) => meshes)) mesh.visible = isShown;
  };
  const paint = (colourOf: ((index: number) => Rgb) | null): void => {
    colours = colourOf;
    // The colours of a layer lie on the flat roofs.
    if (domes) domes.visible = colourOf === null;
    standing?.buildings.paint(colourOf);
    standing?.landmarks.paint(colourOf);
  };

  return {
    city, plan, first, group, showWallThings, paint,
    get stage() { return stage; },
    get standing() { return standing; },
    get life() { return life; },
    rise: () => (stage === "away" ? stand() : approach()),
    fall: () => {
      if (stage === "near") {
        dispose(high, shared);
        [life, streets, scatters, wallThings, stage] = [null, [], [], [], "standing"];
      } else if (stage === "standing") {
        dispose(low, shared);
        [standing, groundFloor, domes, stage] = [null, null, null, "away"];
      }
    },
    look: (eye, looking, reachShare) => {
      const reach = STREETS_M[quality] + STREETS_FOR_HEIGHT * Math.max(0, eye.y - groundAt(city.terrain, eye.x, eye.z));
      for (const { mesh, x, z, radius } of streets) mesh.visible = Math.hypot(x - eye.x, z - eye.z) - radius < reach;
      for (const scatter of scatters) scatter.update(eye, looking, reachShare);
      standing?.landmarks.follow(eye);
    },
  };
}
