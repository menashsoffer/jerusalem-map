import type { MeshStandardMaterial } from "three";
import type { City } from "../data/cityData";
import { distanceToLine } from "../data/geometry";
import { randomFrom } from "../data/random";
import { createRoadFinder, createTrackFinder } from "../data/roadFinder";
import { BAY_M } from "./facadePaint";
import type { GroundFloor, Unit } from "./groundFloor";
import { pavementModels, type PavementModel } from "./pavementModels";
import { createScatter, type Placement, type Scatter } from "./scatter";
import type { ShopKind } from "./shopKinds";
import { PAVEMENT_LIFT_M } from "./streets";
import { groundAt } from "./terrain";

const CLOTHS = ["#b8453a", "#2f6d5c", "#e6d8b4", "#31597d", "#d79a3a", "#f2ede0"];
/** What shopkeepers put before the door, and how often. */
const BEFORE_SHOPS: Partial<Record<ShopKind, readonly (readonly [PavementModel, number])[]>> = {
  grocery: [["fruit", 0.85]], flowers: [["flowers", 1]], books: [["bookcart", 0.4], ["board", 0.3]], clothes: [["rail", 0.45], ["board", 0.2]], shoes: [["rail", 0.15]],
  cafe: [["board", 0.5]], bakery: [["board", 0.45]], gifts: [["stand", 0.6]], home: [["stand", 0.45]], pharmacy: [["board", 0.3]],
};
const LARGE: ReadonlySet<PavementModel> = new Set(["table", "parasol", "fruit", "planterbox"]);
const SMALL: ReadonlySet<PavementModel> = new Set(["stand", "bookcart", "rail", "bollard", "bin"]);
const BESIDE_DOOR_M = 0.3;
const CELL_M = 40;
/** People walk along the middle of a lane and beside the kerb, see walkers.ts. Nothing may stand there. */
const LANE_SHARE = 0.36, KERB_FROM_M = 0.4, KERB_TO_M = 2.2;

interface Way { line: Float32Array; from: number; to: number }

const isClearOf = (others: readonly (readonly [number, number])[], x: number, z: number, away: number): boolean => others.every(([ox, oz]) => Math.hypot(ox - x, oz - z) >= away);

/** Tells whether people pass here. */
function createWayFinder(city: City): (x: number, z: number) => boolean {
  const cells = new Map<string, Way[]>();
  const add = (way: Way): void => {
    for (let i = 0; i + 3 < way.line.length; i += 2) {
      const piece = { ...way, line: way.line.subarray(i, i + 4) }, [ax, az, bx, bz] = piece.line;
      for (let column = Math.floor((Math.min(ax, bx) - way.to) / CELL_M); column <= Math.floor((Math.max(ax, bx) + way.to) / CELL_M); column++) {
        for (let row = Math.floor((Math.min(az, bz) - way.to) / CELL_M); row <= Math.floor((Math.max(az, bz) + way.to) / CELL_M); row++) {
          const key = `${column}/${row}`, cell = cells.get(key);
          if (cell) cell.push(piece);
          else cells.set(key, [piece]);
        }
      }
    }
  };
  for (const { kind, width, line } of city.lines) if (kind === "walk") add({ line, from: 0, to: width * LANE_SHARE + 0.3 });
  for (const { line, width, roadClass } of city.roads) if (roadClass !== "service" && roadClass !== "living_street") add({ line, from: width / 2 + KERB_FROM_M, to: width / 2 + KERB_TO_M });
  return (x, z) => (cells.get(`${Math.floor(x / CELL_M)}/${Math.floor(z / CELL_M)}`) ?? []).some(({ line, from, to }) => {
    const away = distanceToLine(line, x, z);
    return away >= from && away <= to;
  });
}

/** Tables, stalls, planters, bins, bollards and parked bicycles on the pavement. Placed for looks, clear of roads, tracks and the way of the people. */
export function planPavementLife(city: City, { units, frontages, stretches }: GroundFloor, roofAt: (x: number, z: number) => number | null): Partial<Record<PavementModel, Placement[]>> {
  const isRoad = createRoadFinder(city), isTrack = createTrackFinder(city), isWay = createWayFinder(city), taken = new Set<string>(), shaded: (readonly [number, number])[] = [];
  const placed: Partial<Record<PavementModel, Placement[]>> = {};
  const isFree = (x: number, z: number, reach: number, mayBlock = false): boolean => [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]].every(([dx, dz]) =>
    !isRoad(x + dx, z + dz) && !isTrack(x + dx, z + dz) && roofAt(x + dx, z + dz) === null && (mayBlock || !isWay(x + dx, z + dz)));
  /** Puts a thing down unless something stands there already. `reach` is half its size. */
  const put = (model: PavementModel, x: number, z: number, turn: number, reach: number, colour?: string, mayBlock = false): boolean => {
    const key = (dx: number, dz: number): string => `${Math.round((x + dx) / 0.8)}/${Math.round((z + dz) / 0.8)}`;
    const spots = [[0, 0], [reach * 0.8, 0], [-reach * 0.8, 0], [0, reach * 0.8], [0, -reach * 0.8]].map(([dx, dz]) => key(dx, dz));
    if (spots.some((spot) => taken.has(spot)) || !isFree(x, z, reach, mayBlock)) return false;
    spots.forEach((spot) => taken.add(spot));
    (placed[model] ??= []).push({ x, y: groundAt(city.terrain, x, z) + PAVEMENT_LIFT_M, z, turn, colour });
    return true;
  };
  const before = ({ x, z, turn }: Pick<Unit, "x" | "z" | "turn">, out: number, along: number): readonly [number, number] => [x + Math.cos(turn) * out - Math.sin(turn) * along, z + Math.sin(turn) * out + Math.cos(turn) * along];
  for (const { x, z } of city.street.lamps) taken.add(`${Math.round(x / 0.8)}/${Math.round(z / 0.8)}`);

  units.forEach((unit) => {
    const random = randomFrom(`before ${unit.x.toFixed(1)}/${unit.z.toFixed(1)}`), { kind, turn, wide, isShut, luck } = unit;
    // shopGlass.ts puts the door at the left end for a low number, and left is where `along` grows. Goods stand at the other end.
    const doorEnd = luck < 0.5 ? 1 : -1, goodsAt = -doorEnd * (wide / 2 - (wide > BAY_M ? 1.5 : 0.88));
    if (kind === "hall") {
      if (random() < 0.35) put("planter", ...before(unit, 0.36, doorEnd * 1.15), turn, 0.3, undefined, true);
      return;
    }
    if (isShut) return;
    if (kind === "cafe") {
      const cloth = CLOTHS[Math.floor(random() * CLOTHS.length)], hasShade = unit.isPedestrian && random() < 0.6;
      [1.5, 3.4, 5.3].forEach((out, row) => {
        for (let along = -wide / 2 + 0.95, column = 0; along < wide / 2; along += 1.9, column++) {
          // Parasols are wider than the space of a table, so they stand like the dark squares of a chessboard, and never beside those of a neighbour.
          const isShaded = hasShade && row > 0 && (row + column) % 2 === 0 && isClearOf(shaded, ...before(unit, out, along), 2.7), isPlaced = random() < 0.82 && put(isShaded ? "parasol" : "table", ...before(unit, out, along), turn + random() * 1.2, 0.85, cloth);
          if (isPlaced && isShaded) shaded.push(before(unit, out, along));
        }
      });
      // A narrow pavement still has room for two chairs at the wall.
      put("bistro", ...before(unit, 0.5, goodsAt), turn, 0.42, cloth);
    }
    for (const [model, share] of BEFORE_SHOPS[kind] ?? []) {
      if (random() > share) continue;
      const isBoard = model === "board";
      put(model, ...before(unit, isBoard ? 0.95 : 0.46, isBoard ? -doorEnd * (wide / 2 - 0.2) : goodsAt), turn, isBoard ? 0.3 : 0.4, CLOTHS[Math.floor(random() * CLOTHS.length)], true);
    }
  });

  city.buildings.forEach(({ ring, id }, index) => {
    const random = randomFrom(`pavement ${id}`);
    for (const { wall, isPedestrian } of frontages[index]) {
      const i = wall * 2, next = (i + 2) % ring.length, dx = ring[next] - ring[i], dz = ring[next + 1] - ring[i + 1], length = Math.hypot(dx, dz), turn = Math.atan2(-dx, dz);
      const row = stretches[index].get(wall), isShopping = row?.some(({ unit }) => unit !== null && unit.kind !== "hall") ?? false;
      for (let along = 1.6 + random() * 5; along < length - 1.2; along += 6 + random() * 11) {
        // Nothing stands before a door or a shop window.
        const isAtUnit = row?.some(({ from, to, unit }) => unit !== null && along > from - BESIDE_DOOR_M && along < to + BESIDE_DOOR_M) ?? false;
        const spot = { x: ring[i] + (dx * along) / length, z: ring[i + 1] + (dz * along) / length, turn }, luck = random();
        if (isPedestrian && luck < 0.4) put(luck < 0.17 ? "bench" : "planterbox", ...before(spot, 2.9, 0), turn, 0.8);
        else if (isShopping && luck < 0.55) put("bin", ...before(spot, 1.5, 0), turn, 0.3);
        else if (isAtUnit) continue;
        else if (!isShopping && luck < 0.5) put("cabinet", ...before(spot, 0.3, 0), turn, 0.35, undefined, true);
        else if (luck < 0.58) put("bicycle", ...before(spot, 0.4, 0), turn + Math.PI / 2, 0.4, CLOTHS[Math.floor(random() * CLOTHS.length)], true);
        else if (!isShopping && luck < 0.72) put("planter", ...before(spot, 0.36, 0), turn, 0.3, undefined, true);
      }
    }
  });

  // Bollards keep cars off the pavement on both sides of a crossing.
  for (const { x, z, turn, wide, deep, ends } of city.street.crossings) {
    ends.forEach((isOpen, end) => {
      if (!isOpen) return;
      const side = end === 0 ? 1 : -1, out = wide / 2 + 0.45;
      for (const along of [-deep / 2 - 0.5, -deep / 2 - 1.9, deep / 2 + 0.5, deep / 2 + 1.9]) {
        put("bollard", x + Math.cos(turn) * along + Math.sin(turn) * out * side, z + Math.sin(turn) * along - Math.cos(turn) * out * side, turn, 0.12, undefined, true);
      }
    });
  }

  return placed;
}

export function createPavementLife(city: City, groundFloor: GroundFloor, roofAt: (x: number, z: number) => number | null, material: MeshStandardMaterial, quality: "high" | "low"): readonly Scatter[] {
  const placed = planPavementLife(city, groundFloor, roofAt);
  // Small things throw no shadow of their own, and on a phone only what stands out does.
  const models = pavementModels(), reach = quality === "high" ? 1 : 0.5, castShadow = (model: PavementModel): boolean => LARGE.has(model) || (quality === "high" && !SMALL.has(model));
  return (Object.entries(placed) as [PavementModel, Placement[]][]).map(([model, places]) => {
    const { full, simple, reachM } = models[model];
    return createScatter(places, simple
      ? [{ geometry: full, material, reachM: 60 * reach, castShadow: castShadow(model) }, { geometry: simple, material, reachM: reachM * reach, castShadow: quality === "high" }]
      : [{ geometry: full, material, reachM: reachM * reach, castShadow: castShadow(model) }]);
  });
}
