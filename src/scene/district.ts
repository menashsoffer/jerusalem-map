import { CanvasTexture, Group, InstancedMesh, Mesh, MeshStandardMaterial, SRGBColorSpace, Texture, type Material, type Object3D, type Vector3 } from "three";
import type { City } from "../data/cityData";
import { createRoofFinder } from "../data/roofs";
import { createLandmarks, freeParking, planLandmarks, type LandmarkLayer, type LandmarkPlan } from "../landmarks/landmarks";
import type { StoneSet } from "../landmarks/stones";
import type { Guests } from "../life/guests";
import { createLife, lampHalos, type Life, type Moving } from "../life/life";
import { createBuildings, type BuildingLayer, type Rgb } from "./buildings";
import { createRoofDetails } from "./details";
import { planGroundFloor, shopLights, type GroundFloor } from "./groundFloor";
import { paintGround } from "./groundPaint";
import type { InView } from "./inView";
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

/** What people switch on and off, on top of ground, houses, landmarks and paved streets. `street`: trees, lamps, benches, awnings and what stands on roofs. */
export interface Extras extends Moving { street: boolean; /** The real buses. */ buses: boolean }
export type ExtraId = keyof Extras;
const IN_MOTION = ["people", "traffic", "riders", "buses"] as const satisfies readonly ExtraId[];

/** `away`: only its data is here. `standing`: ground, buildings and landmarks. `near`: also streets, and whatever is switched on. */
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
  /** Whether something that is switched on is missing, or the other way round. Only an area that is near has any of it. */
  isFitting(extras: Extras): boolean;
  /** Takes away at once what is switched off. True when something went. */
  trim(extras: Extras): boolean;
  /** Builds what is switched on and missing, in pieces like `rise`. It asks again before every piece, so a switch that changes meanwhile counts. Gives back what could not be built. */
  fit(extras: () => Extras): Generator<void, readonly ExtraId[]>;
  setNight(amount: number): void;
  /** Chooses what is drawn of the small things. `seen`: only those in the picture. */
  look(eye: Vector3, looking: Vector3, reachShare: number, seen: InView | null): void;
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
  const group = new Group(), low = new Group(), high = new Group(), street = new Group();
  high.add(street);
  group.add(low, high);
  let stage: Stage = "away", groundFloor: GroundFloor | null = null, standing: District["standing"] = null, life: Life | null = null;
  let streets: readonly { mesh: Object3D; x: number; z: number; radius: number }[] = [];
  let scatters: readonly Scatter[] = [], wallThings: readonly Scatter[] = [], hasWallThings = true;
  /** What the cars and people that are there now were built for, and the light around the lamps. */
  let lifeFor = "", halos: ReturnType<typeof lampHalos> | null = null, night = 0;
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

  const roofFinder = (): ((x: number, z: number) => number | null) => {
    const roofAt = createRoofFinder(city.buildings.filter((_, index) => !plan.open.has(index)));
    // Things and people keep out of houses and landmarks.
    return (x, z) => roofAt(x, z) ?? (plan.isStone(x, z, 0.4) ? Infinity : null);
  };
  const floorNow = (): GroundFloor => groundFloor ?? planGroundFloor(city, { isReplaced, isStone: plan.isStone });

  function* approach(): Generator<void, void> {
    const { surfaces } = city.street;
    const paved: City = plan.market ? { ...city, street: { ...city.street, surfaces: { ...surfaces, stone: [...surfaces.stone, plan.market.paving] } } } : city;
    const parts: Object3D[] = [];
    const paving = createStreets(paved, surroundings, quality);
    parts.push(paving);
    yield;
    parts.push(createTracks(city, surroundings), createLightRail(city, surroundings), createWalls(city, facades.plain, plan.alleys));
    yield;
    parts.push(createStreetPlates(city, floorNow(), surroundings, quality), createAlleys(city, plan.alleys, stones, quality));
    const blocks: { mesh: Object3D; x: number; z: number; radius: number }[] = [];
    paving.traverse((mesh) => {
      if (!(mesh instanceof Mesh)) return;
      mesh.geometry.computeBoundingSphere();
      const { center, radius } = mesh.geometry.boundingSphere!;
      blocks.push({ mesh, x: center.x, z: center.z, radius });
    });
    streets = blocks;
    high.add(...parts, street);
    stage = "near";
  }

  function* furnish(): Generator<void, void> {
    const floor = floorNow(), isTaken = roofFinder(), platformAt = createPlatformFinder(city);
    // Water heaters belong on ordinary buildings only. Whatever goes by the number of a building needs the whole list instead.
    const ordinary: City = { ...city, buildings: city.buildings.filter((_, index) => !isReplaced(index)) };
    const onWalls = createWallThings(city, floor, objects, quality, isReplaced, (x, z) => coveredUpTo(plan.alleys, x, z));
    yield;
    const others = [...createTrees(city, surroundings, quality, plan.cypresses)];
    yield;
    others.push(...createProps({ ...city, street: { ...city.street, parked: freeParking(city, plan), lamps: city.street.lamps.filter(({ x, z }) => !isInAlley(plan.alleys, x, z)) } }, objects, quality));
    yield;
    others.push(...createRoofDetails(ordinary, objects, quality, createDomeFinder()));
    yield;
    others.push(...createPavementLife(city, floor, (x, z) => isTaken(x, z) ?? platformAt(x, z), objects, quality));
    halos = lampHalos(city);
    wallThings = onWalls;
    scatters = [...others, ...onWalls];
    street.add(halos, ...scatters.flatMap(({ meshes }) => meshes));
    showWallThings(hasWallThings);
    setNight(night);
  }

  /** Riders need people to come from and trams to go with. */
  const lifeKey = ({ people, traffic, riders, buses }: Extras): string =>
    people || traffic || (buses && guests !== undefined) ? [people, traffic, riders && people && traffic].map(Number).join("") : "";
  const dropStreet = (): void => { dispose(street, shared); [scatters, wallThings, halos] = [[], [], null]; };
  const dropLife = (): void => {
    if (!life) return;
    dispose(life.group, shared);
    high.remove(life.group);
    [life, lifeFor] = [null, ""];
  };
  const trim = (extras: Extras): boolean => {
    if (stage !== "near") return false;
    const isStreetOver = !extras.street && halos !== null, isLifeOver = life !== null && lifeKey(extras) === "";
    if (isStreetOver) dropStreet();
    if (isLifeOver) dropLife();
    return isStreetOver || isLifeOver;
  };
  function* fit(extras: () => Extras): Generator<void, readonly ExtraId[]> {
    const missing: ExtraId[] = [];
    if (extras().street && !halos) {
      try {
        for (const _ of furnish()) { yield; if (!extras().street) break; }
      } catch (error) {
        console.error(error);
        missing.push("street");
      }
      yield;
    }
    const now = { ...extras() };
    // One thing that cannot be built must not take the others along, so then it goes on with less.
    for (const left of [now, { ...now, riders: false }, { ...now, traffic: false }, { ...now, people: false }, { ...now, people: false, traffic: false }]) {
      const key = lifeKey(left), lost = IN_MOTION.filter((id) => now[id] && !left[id]);
      if (left.riders && !(left.people && left.traffic)) lost.push("riders");
      if (key === lifeFor) return [...missing, ...lost];
      if (key === "") { dropLife(); return [...missing, ...lost]; }
      try {
        const next = createLife({ ...city, lines: plan.lines }, roofFinder(), objects, vehicleGlass, quality, guests, { people: key[0] === "1", traffic: key[1] === "1", riders: key[2] === "1" });
        dropLife();
        [life, lifeFor] = [next, key];
        high.add(next.group);
        setNight(night);
        return [...missing, ...lost];
      } catch (error) {
        console.error(error);
      }
      yield;
    }
    dropLife();
    return [...missing, ...IN_MOTION.filter((id) => now[id])];
  }
  const setNight = (amount: number): void => {
    night = amount;
    life?.setNight(amount);
    if (!halos) return;
    halos.visible = amount > 0;
    halos.material.opacity = Math.min(1, amount * 1.4);
  };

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
    city, plan, first, group, showWallThings, paint, trim, fit, setNight,
    isFitting: (extras) => stage !== "near" || (extras.street === (halos !== null) && lifeKey(extras) === lifeFor),
    get stage() { return stage; },
    get standing() { return standing; },
    get life() { return life; },
    rise: () => (stage === "away" ? stand() : approach()),
    fall: () => {
      if (stage === "near") {
        dropStreet();
        dispose(high, shared);
        [life, lifeFor, streets, stage] = [null, "", [], "standing"];
      } else if (stage === "standing") {
        dispose(low, shared);
        [standing, groundFloor, domes, stage] = [null, null, null, "away"];
      }
    },
    look: (eye, looking, reachShare, seen) => {
      const reach = STREETS_M[quality] + STREETS_FOR_HEIGHT * Math.max(0, eye.y - groundAt(city.terrain, eye.x, eye.z));
      for (const { mesh, x, z, radius } of streets) mesh.visible = Math.hypot(x - eye.x, z - eye.z) - radius < reach;
      for (const scatter of scatters) scatter.update(eye, looking, reachShare, seen);
      standing?.landmarks.follow(eye);
    },
  };
}
