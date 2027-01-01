import { Group, Mesh, MeshStandardMaterial, type Object3D, type Raycaster } from "three";
import type { City, StreetLine } from "../data/cityData";
import { isInside } from "../data/geometry";
import { randomFrom } from "../data/random";
import { groundAt } from "../scene/terrain";
import { AQSA_SOLID, AQSA_TOP, buildAqsa } from "./aqsa";
import { buildDomeOfTheChain, buildDomeOfTheRock, ROCK_SOLID, ROCK_TOP } from "./domeOfTheRock";
import { FACTS_ONLY, type LandmarkName } from "./facts";
import { buildGreatSynagogue, SYNAGOGUE_SOLID } from "./greatSynagogue";
import { buildHolyTrinity, TRINITY_SOLID, TRINITY_TOP } from "./holyTrinity";
import { buildHolySepulchre, SEPULCHRE_PLACE, SEPULCHRE_SOLID, SEPULCHRE_TOP } from "./holySepulchre";
import { joinSkins, type JoinedMesh } from "./joined";
import { buildKingDavid, KING_DAVID_SOLID } from "./kingDavid";
import { buildKnesset, buildOffices, KNESSET_SOLID, KNESSET_TOP } from "./knesset";
import { buildMarket, isMarketStone, planMarket, walkLines, type MarketPlan } from "./market";
import { Mason, type Block, type Placing, type Skin, type Spot } from "./mason";
import { buildCitadel, buildGoldenGate, buildWall, planWall } from "./oldCity";
import { createWallFinder, isNearEdge } from "./oldCityGround";
import type { StoneSet } from "./stones";
import { buildMount, buildRuin, createMountFinder, planMount, type MountPlan } from "./templeMount";
import { buildBridge, buildWesternWall } from "./westernWall";
import { isStall, planAlleys, throughAlleys, type Alley } from "../oldcity/alleys";
import { createRoofFinder } from "../data/roofs";
import { CENTRE, CENTRE_NAMES, drawCentre, type CentreName } from "../oldcity/cityCentre";
import { drawShapes } from "../oldcity/draw";
import { buildHurva, HURVA_PLACE, HURVA_SOLID, HURVA_TOP_M } from "../oldcity/hurva";
import { buildRedeemer, REDEEMER_PLACE, REDEEMER_SOLID, REDEEMER_TOP_M } from "../oldcity/redeemer";
import { buildYmca, TOWER_M, YMCA_CYPRESSES, YMCA_SOLID } from "./ymca";

type Paint = readonly [number, number, number];
export interface LandmarkHit { name: LandmarkName; /** The building whose card it opens. */ building: number | null; distance: number }
export interface LandmarkLayer {
  group: Group;
  /** Colours the buildings among the landmarks for a layer; null brings back the stone. */
  paint(colourOf: ((index: number) => Paint) | null): void;
  pick(raycaster: Raycaster): LandmarkHit | null;
  /** Leaves out what is too small to see from here. Call it when the view has moved. */
  follow(eye: { x: number; z: number }): void;
}
export interface Place { name: LandmarkName; x: number; y: number; z: number }
/** Where the landmarks stand and which ordinary buildings they replace. Cheap, so that everything else can plan around it. */
export interface LandmarkPlan {
  /** Buildings that are not drawn as ordinary ones. */
  replaced: ReadonlyMap<number, LandmarkName>;
  cypresses: readonly { x: number; z: number }[];
  /** Outlines that nothing stands on any more: small parts that went into a landmark. */
  cleared: ReadonlySet<number>;
  /** Outlines that people can walk into: the cleared ones, and the market with its alleys. `isStone` knows what stands there. */
  open: ReadonlySet<number>;
  /** Gates, the wall and height of the names above the buildings. */
  places: readonly Place[];
  /** Whether a landmark has stone here at the level of the street: the wall of the city without its gates, or a building. */
  isStone(x: number, z: number, margin?: number): boolean;
  /** Whether invented numbers may be shown for a building: not for a part of a landmark, nor for a holy place. */
  isCounted(index: number): boolean;
  /** The holy place that a building belongs to. Its card shows public facts only. */
  holyPlace: ReadonlyMap<number, LandmarkName>;
  /** The lines that people walk on: the map's, but narrow between the stalls of the market. */
  lines: readonly StreetLine[];
  market: MarketPlan | null;
  /** Pieces of the market streets of the Old City that have shops. */
  alleys: readonly Alley[];
}

/** Small domes on the Temple Mount that are drawn from their own outlines. */
const SHRINES = ["5f093ea6-e168-40a3-984d-4f16a23ac99d", "a533097c-70b5-4a10-b4f8-84cfac8bccb0", "25fc954c-ab7b-4e31-9aa7-51027cd3efca", "3065b3c6-e197-43a6-baf9-75d842c8d87b", "879d943b-aa02-4b1d-9557-8c044e169445", "bedd5fac-b14c-4d3b-9bc0-05830fbdbba9", "156af4dc-0fff-4740-be1b-f6fd0a27bdf9"] as const;

/** Foundations of the Umayyad palaces in the archaeological garden south of the mount. The map lists them as buildings. */
const RUINS = ["17ef0a2c-51c0-4538-b333-ae6b93ddd9a2", "65ef154e-05ee-4038-80be-4844e5d6c7ef", "20472384-14ba-423c-a52b-789cebfbdd9f", "cf1b48fe-4204-4746-9b25-747a9492f858",
  // At the foot of the Western Wall, beside Robinson's Arch, and a dig with cisterns below the southern wall.
  "59046937-ac27-4274-8dfd-39f86613e05f", "14a48276-553d-43b2-aaba-26600b4b22e9", "3c687a2d-e4ff-4db7-8c48-11ec2590e273", "ceb26a72-7974-46a4-be5b-57fcf7383ca0", "a0f84328-433d-416f-a988-6b03afc5c4ef"] as const;

/** Mapped outlines that belong to each landmark. The first one is the building whose card opens. */
const OUTLINES = {
  ymca: ["d5d04601-1fe5-4ce7-b0ea-3f17275db3e7", "43e06c39-cb53-4c71-9118-0e100a0119d9", "a58765a1-3630-4c6b-920f-73cea0ccfa03"],
  kingDavid: ["18705e84-d1f1-4724-9ba1-b4d3d2df7197", "3dcfbb08-b040-4b77-b418-f7933085eb6f"],
  citadel: ["e4af1405-6e59-4e23-a125-cd6535b3b855"],
  market: ["ed837d28-d61c-4797-a0b7-fa81ba04c35c"],
  holyTrinity: ["4e92610d-2f91-4b73-9a28-f12d4865d816"],
  // The hall, then the office wings beside it.
  knesset: ["511b7574-b54f-4a58-8d06-c2cd3e756d92", "7b62823d-b967-4cee-b55e-a1a87858dfd2", "1fb7c625-4bb3-4b9c-96c9-3f54939355ac", "814e8d0d-19bb-4445-9871-53f24b925948"],
  greatSynagogue: ["b4b03149-42cb-4923-91c6-1b6923867e22"],
  // These gates are mapped as buildings too.
  damascusGate: ["63db93cf-d489-49c7-b5a7-a6b53a3b9154"],
  newGate: ["d96449a8-8d52-406e-8ad6-6b485e5e8cb0"],
  // Then two outlines on the plaza: one that software saw in an aerial photo, and one under the bridge to the Mughrabi Gate.
  westernWall: ["cb5cf5aa-a8e9-42b9-a458-ad1fbd4997ad", "7dd3f76d-28b8-4e74-bf25-10c66a540e9c", "07fee10a-ad67-443a-aa50-693212a67567"],
  domeOfTheRock: ["43ed5830-761a-4860-b518-99de8d83c613"],
  alAqsa: ["ba814064-401d-40a2-811f-30eb88f3f759"],
  holySepulchre: ["d775f25b-0d94-4f9d-af82-4bbc13dab710"],
  hurva: ["e68637c3-2631-45f4-b954-a45cfda76139"],
  // The church, then its bell tower.
  redeemer: ["35cd5860-d7c5-4470-a638-0d2506609b90", "0d125c95-1635-46fe-8648-59795a7f4e51"],
  // The Dome of the Chain, the arcades at the stairs, and the Mughrabi Gate.
  templeMount: [
    "ff27d048-7bbe-409b-8107-abd4ad304731", "286f84f7-3cee-4306-9039-614b77743853", "6f413068-cac5-4193-86e6-ec98417d4a13", "34314468-fc29-4611-b61e-b816f6950d8d", "17f62356-b88e-4701-838e-5880f4f8fd30",
    "3d032f77-3b01-48bd-8ab6-2a5d9fa83d64", "b3b3a183-515f-4d44-b57e-2ed3c7c53bdc", "9dcf83c4-f8bb-465c-80e8-7c00d3726239", "92f706f1-75f0-4acc-b436-4408e3619e13", "368e695f-fcd5-4928-85b6-e752d2cad456",
    ...SHRINES, ...RUINS,
  ],
  goldenGate: ["7355b897-b170-4442-86a3-dc0f73b96dfa"],
  lionsGate: ["7a12d902-29ce-4000-b85a-10390d8eda88"],
  herodsGate: ["fb80ee8e-02d2-4fd6-97e2-e66ea1cc7145"],
  // Towers of the wall that software took for houses in aerial photos, and the wall around the Temple Mount.
  cityWall: ["1ec77543-a492-4fef-8c04-6587c5057988", "3bcd399c-9fa2-47b1-8c0a-b712f522ec60", "7ecdcb68-ce15-43c6-b565-cb9743e7db17", "c3795aaa-0bf7-495f-9351-5a90b818d858", "a86d6e53-d2aa-4ca6-8779-2809562ce339", "589c9ceb-8004-472c-9b07-05dc99e3eb78",
    "420cae3e-c8e8-4d5b-b19f-08c79afbe016", "93df5800-4147-46da-b71d-771de90ab989", "af780460-ed58-4d2f-9445-2e8a2e8d12af",
    // The foundations of an Ayyubid tower and of the Nea Church, which lie across the wall, and three more towers.
    "32355c28-d3cf-4cda-a47d-f1cf94da80c4", "2746a724-44e4-40e9-8d87-a5f4d15e61aa", "ef445fad-5e44-4df7-9d78-3770e17c54f3", "1ca914a8-a60a-4fe4-b3d2-fce463657f58", "67f1173a-3c61-45c7-8260-fb74ea9d9e15",
    // A tower beside Zion Gate, two on the northern wall, and a foundation at the south east corner of the Temple Mount.
    "b09a0619-0e83-4a53-bb44-29c2e2787417", "f8cbd389-9ab5-4785-8eef-59b3853d8da2", "17c499a6-f94b-4a04-82b5-f3baeeaa2b8f", "eb39ac18-1e7f-4076-ad01-d43ec364422b"],
  ethiopian: [CENTRE.ethiopian.id],
  generali: [CENTRE.generali.id],
  italianHospital: [CENTRE.italianHospital.id],
  notreDame: [CENTRE.notreDame.id],
  cityHall: [CENTRE.cityHall.id],
  // Dug-out walls of the pools and of the churches above them.
  bethesda: ["ae32ed25-0278-4286-a601-1c7f5d58683a", "d6488c9f-2c1c-4b82-9532-432fa427f2df", "6923c189-3ce1-44ef-b873-9b0fa30c8c38", "ff192f83-d71e-4fb3-8630-fc1d186ac16b", "cfe16a10-13ab-44d9-9f9c-ed9fc16d0495", "d81f234e-94e6-4cc4-86e7-f787e33a25e3", "752af5f7-a365-48c1-b5e8-06ef039a7610", "dcb69786-40a5-4f2b-b236-e9bc1aeb6407", "fe14aecb-325c-4b93-ae6d-bbe6a96283e0"],
} as const satisfies Partial<Record<LandmarkName, readonly string[]>>;

/** Ordinary buildings that belong to a holy place: the prayer halls beside the Western Wall and an outline on the edge of its plaza. */
const BESIDE: Readonly<Record<string, LandmarkName>> = { "8655f2eb-b15d-4319-bad1-0d7d950ddc58": "westernWall", "231716ef-f17d-40cb-a1eb-9b80bffb7e95": "westernWall" };

const BUILDINGS = ["ymca", "kingDavid", "citadel", "market", "holyTrinity", "knesset", "greatSynagogue", "westernWall", "domeOfTheRock", "alAqsa", "holySepulchre", "redeemer", "hurva", ...CENTRE_NAMES] as const;
type BuildingName = (typeof BUILDINGS)[number];
const isBuilding = (name: LandmarkName): name is BuildingName => (BUILDINGS as readonly LandmarkName[]).includes(name);

/** Fitted to the mapped outlines. `y` is the level of the entrance. */
export const YMCA_PLACE: Placing = { x: 430.5, y: 790.2, z: 963.1, along: [0.0922, 0.9957], side: -1 };
export const KING_DAVID_PLACE: Placing = { x: 511.65, y: 782.6, z: 959.1, along: [-0.0182, 0.99983], side: 1 };
export const TRINITY_PLACE: Placing = { x: 537.45, y: 801.1, z: 169.3, along: [0.89373, -0.44861], side: 1 };
export const KNESSET_PLACE: Placing = { x: -1100, y: 797, z: 680, along: [0.96719, -0.25405], side: 1 };
export const SYNAGOGUE_PLACE: Placing = { x: -20.5, y: 805.7, z: 785.9, along: [0.56493, 0.82514], side: -1 };
export const ROCK_PLACE: Placing = { x: 1733.05, y: 744.5, z: 552.35, along: [0.1434, 0.98967], side: -1 };
export const AQSA_PLACE: Placing = { x: 1756.95, y: 741, z: 715.3, along: [0.98555, -0.16937], side: -1 };
const CITY_PLACE: Placing = { x: 0, y: 0, z: 0, along: [1, 0], side: 1 };
/** Landmarks with a front of their own: where they stand, what they are built from, and the ground that they take up beside their outline. */
const SITES: Partial<Record<LandmarkName, { placing: Placing; solid: readonly Block[]; build(mason: Mason, ground: (along: number, out: number) => number, isFine: boolean, steps: number, outline: readonly Spot[]): void }>> = {
  ymca: { placing: YMCA_PLACE, solid: YMCA_SOLID, build: buildYmca },
  kingDavid: { placing: KING_DAVID_PLACE, solid: KING_DAVID_SOLID, build: buildKingDavid },
  holyTrinity: { placing: TRINITY_PLACE, solid: TRINITY_SOLID, build: buildHolyTrinity },
  knesset: { placing: KNESSET_PLACE, solid: KNESSET_SOLID, build: buildKnesset },
  greatSynagogue: { placing: SYNAGOGUE_PLACE, solid: SYNAGOGUE_SOLID, build: buildGreatSynagogue },
  domeOfTheRock: { placing: ROCK_PLACE, solid: ROCK_SOLID, build: buildDomeOfTheRock },
  alAqsa: { placing: AQSA_PLACE, solid: AQSA_SOLID, build: buildAqsa },
  holySepulchre: { placing: SEPULCHRE_PLACE, solid: SEPULCHRE_SOLID, build: buildHolySepulchre },
  hurva: { placing: HURVA_PLACE, solid: HURVA_SOLID, build: (mason, _, isFine) => drawShapes(mason, buildHurva(isFine ? "high" : "low")) },
  redeemer: { placing: REDEEMER_PLACE, solid: REDEEMER_SOLID, build: (mason, _, isFine) => drawShapes(mason, buildRedeemer(isFine ? "high" : "low")) },
  ...Object.fromEntries(CENTRE_NAMES.map((name) => [name, { placing: CENTRE[name].placing, solid: CENTRE[name].solid, build: drawCentre(name) }])),
};
const SITE_NAMES = Object.keys(SITES) as (LandmarkName & keyof typeof OUTLINES)[];
/** Beyond this, the stalls and awnings of the market are smaller than a dot. */
const STALLS_REACH_M = { high: 600, low: 450 };
/** Beyond this, a landmark is drawn in plain stone, with one draw call for most of it. */
const SKINS_REACH_M = { high: 700, low: 420 };
const GATE_REACH_M = 15, SITE_REACH_M = 110;
/** Ordinary walls darken the colour of a layer through their stone picture. The plain material here does it by number. */
const STONE_SHADE = 0.68;

/** Small things that stand in outlines of their own, where the ground is otherwise open to people. */
const LOW: ReadonlySet<string> = new Set([...SHRINES, ...RUINS, ...OUTLINES.bethesda]);
const wallLines = (city: City): Float32Array[] => city.street.walls.filter(({ kind }) => kind === "city_wall").map(({ line }) => line);
/** Buildings that stand on the esplanade or on its platform. */
const housesOn = ({ buildings }: City, { mount: { ring } }: MountPlan): number[] => buildings.flatMap(({ centre }, index) => (isInside(ring, centre.x, centre.z) ? [index] : []));
/** The same step from plan to city coordinates that `Mason` takes. */
const toCity = ({ x, z, along: [ax, az], side }: Placing, along: number, out: number): { x: number; z: number } => ({ x: x + ax * along - az * side * out, z: z + az * along + ax * side * out });
const toPlan = ({ x: px, z: pz, along: [ax, az], side }: Placing, x: number, z: number): Spot => [(x - px) * ax + (z - pz) * az, ((z - pz) * ax - (x - px) * az) * side];

function createBlockFinder({ x: px, z: pz, along: [ax, az], side }: Placing, blocks: readonly Block[]): (x: number, z: number, margin: number) => boolean {
  return (x, z, margin) => {
    const dx = x - px, dz = z - pz;
    if (Math.abs(dx) > SITE_REACH_M || Math.abs(dz) > SITE_REACH_M) return false;
    const along = dx * ax + dz * az, out = (dz * ax - dx * az) * side;
    return blocks.some(([a0, a1, b0, b1]) => along > a0 - margin && along < a1 + margin && out > b0 - margin && out < b1 + margin);
  };
}

function createRingFinder(rings: readonly Float32Array[]): (x: number, z: number, margin: number) => boolean {
  const all = rings.map((ring) => ({ ring, spots: Array.from({ length: ring.length / 2 }, (_, i): Spot => [ring[i * 2], ring[i * 2 + 1]]) }));
  return (x, z, margin) => all.some(({ ring, spots }) => Math.abs(spots[0][0] - x) + Math.abs(spots[0][1] - z) < 120 && (isInside(ring, x, z) || spots.some((a, i) => isNearEdge(a, spots[(i + 1) % spots.length], x, z, margin))));
}

const countedIn = (holyPlace: ReadonlyMap<number, LandmarkName>, cleared: ReadonlySet<number>) => (index: number): boolean => !cleared.has(index) && !holyPlace.has(index);

export function planLandmarks(city: City): LandmarkPlan {
  const indexOf = new Map(city.buildings.map(({ id }, index) => [id, index])), replaced = new Map<number, LandmarkName>(), cleared = new Set<number>();
  for (const [name, ids] of Object.entries(OUTLINES) as [keyof typeof OUTLINES, readonly string[]][]) {
    // A landmark whose own outline is gone from the data is not drawn. The towers of the wall lie in several areas.
    if (name !== "cityWall" && !indexOf.has(ids[0])) continue;
    for (const id of ids) {
      const index = indexOf.get(id);
      if (index === undefined) continue;
      replaced.set(index, name);
      if (name !== "knesset" && (id !== ids[0] || !isBuilding(name))) cleared.add(index);
    }
  }
  const wall = planWall(wallLines(city), city.terrain), mount = planMount(city.terrain), level = (x: number, z: number): number => groundAt(city.terrain, x, z);
  for (const index of mount ? housesOn(city, mount) : []) if (!replaced.has(index)) replaced.set(index, "templeMount");
  const holyPlace = new Map([...replaced].filter(([, name]) => FACTS_ONLY.has(name)));
  for (const [id, name] of Object.entries(BESIDE)) { const index = indexOf.get(id); if (index !== undefined) holyPlace.set(index, name); }
  const heights: Record<BuildingName, number> = { ymca: YMCA_PLACE.y + TOWER_M, kingDavid: KING_DAVID_PLACE.y + 34, citadel: level(1015, 700) + 24, market: level(-415, -205) + 9, holyTrinity: TRINITY_PLACE.y + TRINITY_TOP, knesset: KNESSET_PLACE.y + KNESSET_TOP + 4, greatSynagogue: SYNAGOGUE_PLACE.y + 29, westernWall: (mount?.mount.level ?? 0) + 5, domeOfTheRock: ROCK_PLACE.y + ROCK_TOP, alAqsa: AQSA_PLACE.y + AQSA_TOP, holySepulchre: SEPULCHRE_PLACE.y + SEPULCHRE_TOP + 4, redeemer: REDEEMER_PLACE.y + REDEEMER_TOP_M, hurva: HURVA_PLACE.y + HURVA_TOP_M, ...(Object.fromEntries(CENTRE_NAMES.map((name) => [name, CENTRE[name].placing.y + CENTRE[name].top])) as Record<CentreName, number>) };
  const buildings = BUILDINGS.flatMap((name): Place[] => {
    const building = city.buildings[indexOf.get(OUTLINES[name][0]) ?? -1];
    if (!building) return [];
    const spot = name === "ymca" ? toCity(YMCA_PLACE, 0, 3) : building.centre;
    return [{ name, ...spot, y: heights[name] + 5 }];
  });
  const marketOutline = city.buildings.find(({ id }) => id === OUTLINES.market[0]), market = marketOutline ? planMarket(city, marketOutline.ring, level, randomFrom("market")) : null;
  const roofAt = createRoofFinder(city.buildings.filter((_, index) => !cleared.has(index))), alleys = planAlleys(city.lines, roofAt, level), streets = throughAlleys(city.lines, alleys);
  const stones: ((x: number, z: number, margin: number) => boolean)[] = [
    ...(wall ? [createWallFinder(wall, city.terrain)] : []),
    ...(mount ? [createMountFinder(mount), createRingFinder(city.buildings.filter(({ id }) => LOW.has(id)).map(({ ring }) => ring))] : []),
    ...SITE_NAMES.flatMap((name) => { const site = SITES[name]; return site && indexOf.has(OUTLINES[name][0]) ? [createBlockFinder(site.placing, site.solid)] : []; }),
    ...(market ? [(x: number, z: number, margin: number): boolean => isMarketStone(market, x, z, margin)] : []),
    ...(alleys.length > 0 ? [(x: number, z: number, margin: number): boolean => isStall(alleys, x, z, margin)] : []),
  ];
  // The name of the wall stands once, on its western side.
  const [wx, wz] = (wall?.jaffaGate ? wall.paths[0].spots.find(([x, z]) => x < 845 && z > 470) : undefined) ?? [];
  const marketIndex = indexOf.get(OUTLINES.market[0]);
  return {
    replaced, cleared, open: new Set([...cleared, ...(marketIndex === undefined ? [] : [marketIndex])]),
    cypresses: replaced.size > 0 && indexOf.has(OUTLINES.ymca[0]) ? YMCA_CYPRESSES.map(([along, out]) => toCity(YMCA_PLACE, along, out)) : [],
    places: [...buildings, ...(wx !== undefined && wz !== undefined ? [{ name: "cityWall" as const, x: wx, y: level(wx, wz) + 17, z: wz }] : []),
      ...(mount ? [{ name: "templeMount" as const, x: 1700, y: mount.mount.level + 14, z: 400 }] : []), ...(indexOf.has(OUTLINES.bethesda[0]) ? [{ name: "bethesda" as const, x: 1783, y: level(1783, 173) + 12, z: 173 }] : []), ...(wall?.gates ?? []).map((gate): Place => ({ ...gate, y: level(gate.x, gate.z) + 19 }))],
    isCounted: countedIn(holyPlace, cleared), holyPlace,
    isStone: (x, z, margin = 0) => stones.some((isHere) => isHere(x, z, margin)),
    lines: market ? walkLines(streets, market) : streets, market, alleys,
  };
}

/** The places of parked cars, without those that a landmark takes up. */
export const freeParking = (city: City, plan: LandmarkPlan): City["street"]["parked"] => city.street.parked.filter(({ x, z }) => !plan.isStone(x, z, 1));

/** The plans of several areas as one. `first` is the number that the first building of an area has on the whole map. */
export function joinPlans(parts: readonly { plan: LandmarkPlan; first: number }[]): LandmarkPlan {
  const shifted = (pick: (plan: LandmarkPlan) => ReadonlySet<number>): Set<number> => new Set(parts.flatMap(({ plan, first }) => [...pick(plan)].map((index) => index + first)));
  const named = (pick: (plan: LandmarkPlan) => ReadonlyMap<number, LandmarkName>): Map<number, LandmarkName> => new Map(parts.flatMap(({ plan, first }) => [...pick(plan)].map(([index, name]) => [index + first, name] as const)));
  const holyPlace = named((plan) => plan.holyPlace), cleared = shifted((plan) => plan.cleared);
  return {
    replaced: named(({ replaced }) => replaced), cleared, isCounted: countedIn(holyPlace, cleared), holyPlace, open: shifted(({ open }) => open),
    cypresses: parts.flatMap(({ plan }) => plan.cypresses), places: parts.flatMap(({ plan }) => plan.places), lines: parts.flatMap(({ plan }) => plan.lines),
    isStone: (x, z, margin) => parts.some(({ plan }) => plan.isStone(x, z, margin)),
    alleys: parts.flatMap(({ plan }) => plan.alleys),
    market: parts.find(({ plan }) => plan.market)?.plan.market ?? null,
  };
}

export function createLandmarks(city: City, plan: LandmarkPlan, stones: StoneSet, tinted: () => MeshStandardMaterial, quality: "high" | "low"): LandmarkLayer {
  const group = new Group(), isFine = quality === "high", steps = isFine ? 12 : 6;
  const nameOf = new Map<Object3D, LandmarkName>(), skinOf = new Map<Mesh, Skin>(), joined = new Map<LandmarkName, JoinedMesh>();
  const add = (name: LandmarkName, mason: Mason, hasShadow = true): void => {
    for (const [skin, geometry] of mason.build()) {
      const mesh = new Mesh(geometry, stones.material(skin));
      // On the wall only the stone itself throws a shadow that one can see.
      mesh.castShadow = hasShadow && (name !== "cityWall" || skin === "rampart") && skin !== "sheet" && (isFine || name !== "market" || skin !== "metal");
      mesh.receiveShadow = true;
      group.add(mesh);
      nameOf.set(mesh, name);
      skinOf.set(mesh, skin);
    }
  };
  const has = (name: LandmarkName): boolean => [...plan.replaced.values()].includes(name);
  for (const name of SITE_NAMES) {
    const site = SITES[name];
    if (!site || !has(name)) continue;
    const { placing, build } = site, mason = new Mason(placing, steps, randomFrom(name)), ring = city.buildings.find(({ id }) => id === OUTLINES[name][0])?.ring ?? new Float32Array();
    build(mason, (along, out) => {
      const { x, z } = toCity(placing, along, out);
      return groundAt(city.terrain, x, z) - placing.y;
    }, isFine, steps, Array.from({ length: ring.length / 2 }, (_, i) => toPlan(placing, ring[i * 2], ring[i * 2 + 1])));
    const whole = joinSkins(mason.build());
    whole.dress(stones.material);
    whole.mesh.castShadow = whole.mesh.receiveShadow = true;
    group.add(whole.mesh);
    nameOf.set(whole.mesh, name);
    joined.set(name, whole);
  }
  if (has("knesset")) {
    const mason = new Mason(CITY_PLACE, steps, randomFrom("offices"));
    for (const [index, name] of plan.replaced) if (name === "knesset" && city.buildings[index].id !== OUTLINES.knesset[0]) buildOffices(mason, city.buildings[index]);
    add("knesset", mason);
  }
  if (plan.market) {
    const mason = new Mason(CITY_PLACE, isFine ? 8 : 4, randomFrom("market walls")), goods = new Mason(CITY_PLACE, 4, randomFrom("market goods"));
    buildMarket(mason, goods, plan.market, (x, z) => groundAt(city.terrain, x, z), isFine, randomFrom("market shops"));
    add("market", mason);
    add("market", goods, false);
  }

  const mount = planMount(city.terrain);
  if (mount) {
    const mason = new Mason(CITY_PLACE, steps, randomFrom("mount")), among = (ids: readonly string[]): City["buildings"][number][] => city.buildings.filter(({ id }) => ids.includes(id)), houses = housesOn(city, mount).filter((index) => plan.replaced.get(index) === "templeMount" && !plan.cleared.has(index)).map((index) => city.buildings[index]), chain = city.buildings.find(({ id }) => id === OUTLINES.templeMount[0]);
    buildMount(mason, city.terrain, mount, { shrines: among(SHRINES), houses, ruins: among(RUINS) }, isFine);
    if (chain) buildDomeOfTheChain(mason, [chain.centre.x, chain.centre.z], mount.platform.level, isFine);
    add("templeMount", mason);
    const pools = new Mason(CITY_PLACE, steps, randomFrom("bethesda"));
    for (const { ring } of among(OUTLINES.bethesda)) buildRuin(pools, city.terrain, ring);
    add("bethesda", pools);
    const prayer = new Mason(CITY_PLACE, steps, randomFrom("western wall"));
    buildWesternWall(prayer, mount, randomFrom("stones of the western wall"), isFine);
    buildBridge(prayer, mount, isFine);
    add("westernWall", prayer);
  }
  const wall = planWall(wallLines(city), city.terrain), street = wall?.jaffaGate ? groundAt(city.terrain, wall.jaffaGate[0][0], wall.jaffaGate[0][1]) : 0;
  if (wall) {
    // One mesh per stretch, so that the parts out of sight are skipped.
    const parts = new Map<string, Mason>();
    buildWall((part) => {
      const known = parts.get(part) ?? new Mason(CITY_PLACE, steps, randomFrom(part));
      parts.set(part, known);
      return known;
    }, city.terrain, wall);
    for (const mason of parts.values()) add("cityWall", mason);
    const golden = city.buildings.find(({ id }) => id === OUTLINES.goldenGate[0]);
    if (golden && mount) {
      const mason = new Mason(CITY_PLACE, steps, randomFrom("golden gate"));
      buildGoldenGate(mason, golden.ring, mount.mount.level, isFine);
      add("cityWall", mason);
    }
  }
  const outline = city.buildings.find(({ id }) => id === OUTLINES.citadel[0]);
  if (outline && wall?.jaffaGate) {
    const mason = new Mason(CITY_PLACE, steps, randomFrom("citadel"));
    buildCitadel(mason, city.terrain, outline.ring, street);
    add("citadel", mason);
  }

  const stalls = [...skinOf].filter(([mesh, skin]) => skin === "metal" && nameOf.get(mesh) === "market").map(([mesh]) => mesh);
  const firstOf = (name: LandmarkName): number | null => [...plan.replaced].find(([, owner]) => owner === name)?.[0] ?? null;
  const tints = new Map(BUILDINGS.filter((name) => has(name) && !FACTS_ONLY.has(name)).map((name) => [name as LandmarkName, tinted()]));
  return {
    group,
    paint: (colourOf) => {
      const dressing = (name: LandmarkName | undefined): ((skin: Skin) => MeshStandardMaterial) => {
        const tint = name && tints.get(name), index = name ? firstOf(name) : null;
        if (tint && index !== null && colourOf) tint.color.setRGB(...colourOf(index)).multiplyScalar(STONE_SHADE);
        return (skin) => (tint && colourOf && skin !== "glass" && skin !== "lit" && skin !== "sheet" ? tint : stones.material(skin));
      };
      for (const [mesh, skin] of skinOf) mesh.material = dressing(nameOf.get(mesh))(skin);
      for (const [name, { dress }] of joined) dress(dressing(name), colourOf !== null && tints.has(name));
    },
    follow: ({ x, z }) => {
      for (const mesh of stalls) mesh.visible = Math.hypot(x - (mesh.geometry.boundingSphere?.center.x ?? x), z - (mesh.geometry.boundingSphere?.center.z ?? z)) < STALLS_REACH_M[quality];
      for (const { mesh, setFar } of joined.values()) { const middle = mesh.geometry.boundingSphere?.center; setFar(middle !== undefined && Math.hypot(x - middle.x, z - middle.z) > SKINS_REACH_M[quality]); }
    },
    pick: (raycaster) => {
      const hit = raycaster.intersectObject(group, true)[0], name = hit && nameOf.get(hit.object);
      if (!name) return null;
      if (name !== "cityWall") return { name, building: FACTS_ONLY.has(name) ? null : firstOf(name), distance: hit.distance };
      const gate = wall?.gates.find(({ x, z }) => Math.hypot(x - hit.point.x, z - hit.point.z) < GATE_REACH_M);
      return { name: gate?.name ?? name, building: null, distance: hit.distance };
    },
  };
}
