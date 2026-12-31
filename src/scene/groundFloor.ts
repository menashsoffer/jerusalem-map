import type { Building, City } from "../data/cityData";
import { findFrontages, type Frontage } from "../data/frontages";
import { randomFrom } from "../data/random";
import { hasShops, SHOPPING_STREETS } from "../data/shopping";
import { BAY_M, STOREY_M } from "./facadePaint";
import { SHOP_KINDS, shopKindFor, SIGNS, type ShopKind } from "./shopKinds";
import { PAVEMENT_LIFT_M } from "./streets";
import type { Glow } from "./surroundings";
import { groundAt } from "./terrain";

/** One shop or front door, one to three window bays wide. Invented, for looks only. */
export interface Unit {
  building: number;
  kind: ShopKind;
  isShut: boolean;
  /** Row of SIGNS, or null for a front door. */
  sign: number | null;
  /** Middle of the unit at the wall, and the angle that looks out of it. */
  x: number; z: number; turn: number;
  /** Heights: the floor of the shop, the top of its opening and the place where the storey above begins. */
  floor: number; opening: number; top: number;
  wide: number;
  street: string;
  isPedestrian: boolean;
  /** 0 to 1, steady for this unit. */
  luck: number;
}

/** A stretch of one wall. Plain stone reaches up to `windowsFrom`; the painted storeys start there. */
export interface Stretch { from: number; to: number; windowsFrom: number; unit: Unit | null }
export interface GroundFloor {
  /** For each building, the stretches of every wall that looks onto a street, by the number of the wall. */
  stretches: readonly ReadonlyMap<number, readonly Stretch[]>[];
  units: readonly Unit[];
  frontages: readonly (readonly Frontage[])[];
}

const HEADROOM_M = 2.95;
const LOWEST_HEADROOM_M = 2.8;
/** Between the opening and the storey above: the sign, clear of the slab of a balcony. */
const SIGN_ROOM_M = 0.84;
const TALLEST_OPENING_M = 3.1;
/** A wider shop would need a high step at one end. */
const STEEPEST_M = 0.45;
/** The ground may cover this much of the lowest painted storey: its windows start higher. */
const BURIED_M = 0.6;
const MAPPED_AS_SHOPS = new Set(["retail", "commercial", "hotel", "office"]);

/** Top of the storeys that have windows. */
export const windowsTopOf = ({ ground, floors, height }: Building): number => ground + Math.max(1, Math.min(floors, Math.floor(height / STOREY_M))) * STOREY_M;

/** What the landmarks take from ordinary buildings: those they replace, and the ground they stand on. */
interface Taken { isReplaced(index: number): boolean; isStone(x: number, z: number): boolean }
/** Stone this far before a wall hides whatever is on it. */
const BEFORE_WALL_M = [0.1, 0.5, 1];
const NOTHING_TAKEN: Taken = { isReplaced: () => false, isStone: () => false };

/** Where the wall of a building meets the pavement: shops, front doors, and windows that start above the ground on every slope. A landmark that replaces a building has walls of its own. */
export function planGroundFloor(city: City, { isReplaced, isStone }: Taken = NOTHING_TAKEN): GroundFloor {
  const frontages = findFrontages(city).map((walls, index) => (isReplaced(index) ? [] : walls.filter(({ wall }) => {
    const { ring } = city.buildings[index], i = wall * 2, next = (i + 2) % ring.length, dx = ring[next] - ring[i], dz = ring[next + 1] - ring[i + 1], length = Math.hypot(dx, dz);
    const isShut = (share: number, out: number): boolean => isStone(ring[i] + dx * share + (dz * out) / length, ring[i + 1] + dz * share - (dx * out) / length);
    return !BEFORE_WALL_M.some((out) => [0.1, 0.3, 0.5, 0.7, 0.9].some((share) => isShut(share, out)));
  }))), units: Unit[] = [];
  const stretches = city.buildings.map((building, index) => {
    const walls = new Map<number, Stretch[]>();
    if (building.height < STOREY_M) return walls;
    const random = randomFrom(`ground floor ${building.id}`), { ring, ground } = building, windowsTop = windowsTopOf(building);
    // No shop is invented in a named place, unless mappers say that the building holds shops.
    const mayHaveShops = hasShops(building) && (!building.name || MAPPED_AS_SHOPS.has(building.use ?? ""));
    let hasDoor = false;
    for (const { wall, street, isPedestrian } of frontages[index]) {
      const i = wall * 2, next = (i + 2) % ring.length, dx = ring[next] - ring[i], dz = ring[next + 1] - ring[i + 1], length = Math.hypot(dx, dz);
      const bays = Math.floor(length / BAY_M), margin = (length - bays * BAY_M) / 2, isShopping = mayHaveShops && SHOPPING_STREETS.has(street);
      const at = (along: number, out: number): { x: number; z: number } => ({ x: ring[i] + (dx * along + dz * out) / length, z: ring[i + 1] + (dz * along - dx * out) / length });
      const groundOf = (along: number): number => { const { x, z } = at(along, 0.5); return groundAt(city.terrain, x, z) + PAVEMENT_LIFT_M; };
      const row: Stretch[] = [];
      for (let bay = 0; bay < bays;) {
        const luck = random(), isDoor: boolean = !hasDoor && (isShopping ? luck < 0.22 || bay === bays - 1 : bay >= Math.floor((bays - 1) / 2));
        let wide = isDoor || !isShopping ? 1 : luck < 0.6 ? 1 : luck < 0.9 ? 2 : 3;
        const rise = (count: number): number => Math.abs(groundOf(margin + bay * BAY_M) - groundOf(margin + (bay + count) * BAY_M));
        while (wide > 1 && (bay + wide > bays || rise(wide) > STEEPEST_M)) wide -= 1;
        const from = bay === 0 ? 0 : margin + bay * BAY_M, to = bay + wide === bays ? length : margin + (bay + wide) * BAY_M;
        const middle = margin + (bay + wide / 2) * BAY_M, ends = [margin + bay * BAY_M, margin + (bay + wide) * BAY_M].map(groundOf);
        const floor = (Math.max(...ends) + groundOf(middle)) / 2 + 0.03;
        const storeyAbove = (room: number): number => ground + Math.ceil((floor + room - ground) / STOREY_M) * STOREY_M;
        let unit: Unit | null = null, windowsFrom = ground + Math.ceil((Math.max(...ends) - BURIED_M - ground) / STOREY_M) * STOREY_M;
        if (isShopping || isDoor) {
          const top = storeyAbove(storeyAbove(HEADROOM_M) > windowsTop + 0.01 ? LOWEST_HEADROOM_M : HEADROOM_M);
          if (top <= windowsTop + 0.01) {
            const kind = isDoor ? "hall" : shopKindFor(street, random()), signs = SIGNS.flatMap((sign, number) => (sign.kind === kind ? [number] : []));
            unit = {
              building: index, kind, isShut: !isDoor && random() < 0.14, sign: isDoor ? null : signs[Math.floor(random() * signs.length)],
              ...at(middle, 0), turn: Math.atan2(-dx, dz), floor, opening: isDoor ? floor + 2.35 : Math.min(floor + TALLEST_OPENING_M, top - SIGN_ROOM_M), top,
              wide: wide * BAY_M, street, isPedestrian, luck: random(),
            };
            units.push(unit);
            windowsFrom = top;
            hasDoor ||= isDoor;
          }
        }
        const last = row[row.length - 1];
        // Bays that look the same become one stretch, which saves corners.
        if (last && !last.unit && !unit && last.windowsFrom === windowsFrom) last.to = to;
        else row.push({ from, to, windowsFrom: Math.min(windowsFrom, windowsTop), unit });
        bay += wide;
      }
      walls.set(wall, row);
    }
    return walls;
  });
  return { stretches, units, frontages };
}

/** Lit shop windows also light the pavement before them at night. */
export const shopLights = ({ units }: GroundFloor): readonly Glow[] => units.filter(({ kind, isShut }) => kind !== "hall" && !isShut)
  .map(({ x, z, turn, wide }) => ({ x: x + Math.cos(turn) * 1.6, z: z + Math.sin(turn) * 1.6, reachM: 2.6 + wide * 0.35, power: 0.5 }));

export const kindNumber = (kind: ShopKind): number => SHOP_KINDS.indexOf(kind);
