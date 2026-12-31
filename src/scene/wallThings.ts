import type { MeshStandardMaterial } from "three";
import { isWorship, type Building, type City } from "../data/cityData";
import { randomFrom } from "../data/random";
import { BAY_M, balconyAt, STOREY_M, windowOf } from "./facadePaint";
import type { GroundFloor, Unit } from "./groundFloor";
import { createScatter, type Level, type Placement, type Scatter } from "./scatter";
import { wallKind } from "./stoneAge";
import { PAVEMENT_LIFT_M } from "./streets";
import { groundAt } from "./terrain";
import { AWNING_M, wallModels, type WallModel } from "./wallModels";

const AWNINGS = ["#9c4a3a", "#3f6a80", "#c39a4a", "#5c7a55", "#d8d2c2", "#7a3f4d", "#2f4f4a", "#b8653a"];
const LAUNDRY = ["#e9e6de", "#b7c6d3", "#d7b3a6", "#8fa3b8", "#c9d1bf"];
/** Railings of one building are alike. */
const RAILINGS: readonly (readonly [model: WallModel, share: number])[] = [["bars", 34], ["parapet", 30], ["pale", 14], ["glass", 10], ["slats", 12]];

/** On a phone these throw no shadow of their own. */
const SMALL: ReadonlySet<WallModel> = new Set(["sill", "laundry", "plants"]);
const TINY: ReadonlySet<WallModel> = new Set(["bars-window", "lamp"]);

const HEAD_M = 2.1;
/** Where the front edge hangs: metres from the wall, and below the head of the opening. */
export const AWNING_EDGE = { out: 1.24, below: 0.65 };

interface Bay { x: number; y: number; z: number; turn: number; bay: number; storey: number; wall: number }

/** Calls back for the middle of every window bay of a building, at the floor of its storey, also below the entrance on a slope. */
function eachBay(building: Building, visit: (bay: Bay) => void): void {
  const { ring, ground, base, floors, height } = building;
  const storeys = Math.max(1, Math.min(floors, Math.floor(height / STOREY_M))), lowest = Math.floor((base - ground) / STOREY_M);
  for (let i = 0; i < ring.length; i += 2) {
    const next = (i + 2) % ring.length;
    const dx = ring[next] - ring[i], dz = ring[next + 1] - ring[i + 1], length = Math.hypot(dx, dz), bays = Math.floor(length / BAY_M);
    for (let bay = 0; bay < bays; bay++) {
      const along = ((length - bays * BAY_M) / 2 + (bay + 0.5) * BAY_M) / length;
      for (let storey = lowest; storey < storeys; storey++) {
        visit({ x: ring[i] + dx * along, z: ring[i + 1] + dz * along, y: ground + storey * STOREY_M, turn: Math.atan2(-dx, dz), bay, storey, wall: i / 2 });
      }
    }
  }
}

function pickRailing(luck: number): WallModel {
  let left = luck * RAILINGS.reduce((sum, [, share]) => sum + share, 0);
  for (const [model, share] of RAILINGS) if ((left -= share) < 0) return model;
  return "bars";
}

/** Whether a shop has an awning. People pass under its front edge, also at the higher end of a shop on a slope. */
export function hasAwning(city: City, { kind, isShut, luck, opening, x, z, turn, wide }: Unit): boolean {
  if (kind === "hall" || isShut || luck > 0.7) return false;
  const pavement = Math.max(...[-wide / 2, 0, wide / 2].map((along) => groundAt(city.terrain, x + Math.cos(turn) * AWNING_EDGE.out - Math.sin(turn) * along, z + Math.sin(turn) * AWNING_EDGE.out + Math.cos(turn) * along))) + PAVEMENT_LIFT_M;
  return opening - AWNING_EDGE.below - pavement >= HEAD_M;
}

/** Balconies and what people keep on them, air conditioners, window bars and awnings. Placed for looks. */
export function createWallThings(city: City, { units, frontages, stretches }: GroundFloor, material: MeshStandardMaterial, quality: "high" | "low", isReplaced: (index: number) => boolean = () => false, marketAt: (x: number, z: number) => number = () => 0): readonly Scatter[] {
  const placed: Partial<Record<WallModel, Placement[]>> = {};
  const put = (model: WallModel, place: Placement): void => { (placed[model] ??= []).push(place); };
  city.buildings.forEach((building, index) => {
    if (building.areaM2 < 60 || isReplaced(index) || isWorship(building)) return;
    const random = randomFrom(`walls ${building.id}`), kind = wallKind(building), railing = pickRailing(random()), isHome = !building.name && building.floors > 1;
    const facing = new Set(frontages[index].map(({ wall }) => wall)), { sill, tall, hasRoomBeside } = windowOf(kind), hasBars = isHome && random() < 0.4;
    const closedShare = isHome ? random() * 0.45 : 0, awning = AWNINGS[Math.floor(random() * AWNINGS.length)];
    eachBay(building, ({ x, y, z, turn, bay, wall }) => {
      const out = (distance: number, along = 0): { x: number; z: number } => ({ x: x + Math.cos(turn) * distance - Math.sin(turn) * along, z: z + Math.sin(turn) * distance + Math.cos(turn) * along });
      const before = out(1.2), clear = y - groundAt(city.terrain, before.x, before.z), luck = random(), detail = random();
      // The painted storeys of a street wall start above its shops and above the slope.
      const row = stretches[index].get(wall), middle = Math.hypot(x - building.ring[wall * 2], z - building.ring[wall * 2 + 1]);
      const from = row?.find((stretch) => middle < stretch.to)?.windowsFrom ?? building.ground;
      if (y < from - 0.1 || clear < -0.7) return;
      // The shops of a market street cover the wall up to their signs, or up to the roof of the street.
      if (clear < marketAt(before.x, before.z)) return;
      if (balconyAt(kind, bay)) {
        if (clear < 2.4) return;
        const isClosed = luck < closedShare;
        put(isClosed ? "closed" : railing, { x, y, z, turn });
        if (!isClosed && isHome && detail < 0.3) put("plants", { ...out(0.98, luck * 0.8 - 0.4), y: railing === "parapet" ? y + 0.72 : y, turn });
        else if (!isClosed && isHome && detail > 0.86 && !facing.has(wall)) put("laundry", { ...out(1.22), y, turn, colour: LAUNDRY[Math.floor(luck * 97) % LAUNDRY.length] });
        return;
      }
      if (hasBars && hasRoomBeside && clear < 3.4 && tall < 1.6) put("bars-window", { ...out(0), y: y + sill, turn });
      if (luck < 0.15 && hasRoomBeside && clear > 1.8) put("cooler", { ...out(0, 1.12), y: y + 0.3, turn });
      else if (luck > 0.93 && isHome && clear > 2.4 && hasRoomBeside) put("sill", { ...out(0), y: y + sill, turn });
      else if (luck > 0.89 && hasRoomBeside && clear > 2) put("hood", { ...out(0), y: y + sill + tall, turn, colour: awning });
    });
  });
  for (const unit of units) {
    const { kind, x, z, turn, opening, wide, luck, building } = unit;
    const colours = randomFrom(`awning ${building}`), own = AWNINGS[Math.floor(colours() * AWNINGS.length)];
    if (kind === "hall") { put("lamp", { x, z, turn, y: opening + 0.27 }); continue; }
    if (!hasAwning(city, unit) || marketAt(x + Math.cos(turn), z + Math.sin(turn)) > 0) continue;
    const colour = luck < 0.4 ? own : AWNINGS[Math.floor(luck * 131) % AWNINGS.length], model = luck * 10 % 1 < 0.45 ? "striped" : "awning";
    for (let along = -wide / 2 + AWNING_M / 2; along < wide / 2; along += AWNING_M) put(model, { x: x - Math.sin(turn) * along, z: z + Math.cos(turn) * along, y: opening - 0.2, turn, colour });
  }
  const models = wallModels(), near = quality === "high" ? 130 : 55, far = quality === "high" ? 560 : 240;
  const reachOf: Partial<Record<WallModel, number>> = { cooler: near * 1.4, "bars-window": near, plants: near * 1.2, laundry: near * 1.4, sill: near, hood: near * 1.6, lamp: near, awning: far * 0.8, striped: far * 0.8 };
  return (Object.entries(placed) as [WallModel, Placement[]][]).map(([model, places]) => {
    const { full, simple } = models[model], levels: Level[] = [{ geometry: full, material, reachM: reachOf[model] ?? near, castShadow: !TINY.has(model) && (quality === "high" || !SMALL.has(model)) }];
    if (simple) levels.push({ geometry: simple, material, reachM: far });
    return createScatter(places, levels);
  });
}
