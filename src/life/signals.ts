import { Color, Matrix4, type InstancedMesh } from "three";
import type { City } from "../data/cityData";
import type { StopLine } from "../data/streetData";
import { GREEN_AT_M, LENS_STEP_M, type SignalModels } from "../scene/signalModels";
import { setPose } from "../scene/scatter";
import { groundAt } from "../scene/terrain";
import type { Light, Traffic } from "./traffic";

const PAVEMENT_M = 0.21;
const STEPS_UP: Record<Light, number> = { green: 0, amber: 1, red: 2 };
const ARM_M = 4;

/** One direction of traffic at a junction. */
interface Way { node: number; dx: number; dz: number }
interface Head { place: "post" | "arm" | "walk"; /** The traffic it speaks of. People may walk only when none of it moves. */ ways: readonly Way[]; x: number; y: number; z: number; turn: number; scale: number }

export interface Signals { step(): void; canCross(crossing: number): boolean }

/**
 * Traffic lights: one post beside every stop line, with an arm over wide roads, and small ones for people at both ends of a crossing.
 * The junctions with lights are mapped; the posts stand where the guide puts them. The idea of arms and lights for people is Grok's.
 */
export function createSignals(city: City, traffic: Traffic, models: SignalModels, add: (geometry: SignalModels[keyof SignalModels], amount: number, castShadow?: boolean) => InstancedMesh, isFree: (x: number, z: number) => boolean = () => true): Signals {
  const { street, terrain } = city, heads: Head[] = [], matrix = new Matrix4();
  const posts: [keyof SignalModels, number, number, number, number][] = [];
  for (const { x, z, turn, hasArm, node, post } of street.stopLines) {
    if (post === null) continue;
    const dx = Math.cos(turn), dz = Math.sin(turn), px = x - dz * post, pz = z + dx * post, y = groundAt(terrain, px, pz) + PAVEMENT_M;
    const facing = turn + Math.PI, common = { ways: [{ node, dx, dz }], y, turn: facing, scale: 1 };
    posts.push([hasArm ? "arm" : "post", px, y, pz, facing]);
    heads.push({ ...common, place: "post", x: px, z: pz });
    if (hasArm) heads.push({ ...common, place: "arm", x: px + dz * ARM_M, z: pz - dx * ARM_M });
  }
  const waysOf = new Map<number, Way[]>();
  for (const [crossing, { x, z, turn, wide, deep, hasLights, stopLine, ends }] of street.crossings.entries()) {
    if (!hasLights || street.stopLines.length === 0) continue;
    const dx = Math.cos(turn), dz = Math.sin(turn);
    // Its own stop line, or the nearest one of the same road.
    const away = (line: StopLine): number => Math.hypot(line.x - x, line.z - z) + (Math.abs(Math.cos(line.turn - turn)) > 0.8 ? 0 : 60);
    const own = stopLine === null ? street.stopLines.reduce((best, line) => (away(line) < away(best) ? line : best)) : street.stopLines[stopLine];
    // Every other stop line right before this crossing counts too.
    const facing = street.stopLines.filter((line) => {
      const lx = Math.cos(line.turn), lz = Math.sin(line.turn), forward = (x - line.x) * lx + (z - line.z) * lz, beside = Math.abs((z - line.z) * lx - (x - line.x) * lz);
      return line !== own && forward > 0 && forward < deep / 2 + 4 && beside < (wide + line.wide) / 2 && Math.abs(lx * dx + lz * dz) > 0.8;
    });
    const ways = [own, ...facing].map(({ node, turn: way }) => ({ node, dx: Math.cos(way), dz: Math.sin(way) }));
    waysOf.set(crossing, ways);
    for (const side of [-1, 1]) {
      if (!ends[side < 0 ? 0 : 1]) continue;
      // Beside the crossing's edge where the pavement is there, or else a little further back or inward.
      const spot = [0.5, 0.9, 1.4].flatMap((back) => [-(deep / 2 + 0.3), deep / 2 + 0.3, -(deep / 2 - 0.4), deep / 2 - 0.4].map((along) => {
        const reach = side * (wide / 2 + back);
        return { px: x - dz * reach + dx * along, pz: z + dx * reach + dz * along };
      })).find(({ px, pz }) => isFree(px, pz));
      if (!spot) continue;
      const { px, pz } = spot;
      const y = groundAt(terrain, px, pz) + PAVEMENT_M, facing = Math.atan2(-dx * side, dz * side);
      posts.push(["walk", px, y, pz, facing]);
      heads.push({ place: "walk", ways, x: px, y, z: pz, turn: facing, scale: 0.66 });
    }
  }
  for (const kind of ["post", "arm", "walk"] as const) {
    const own = posts.filter(([name]) => name === kind), mesh = add(models[kind], Math.max(1, own.length), true);
    own.forEach(([, x, y, z, turn], i) => mesh.setMatrixAt(i, setPose(matrix, x, y, z, turn)));
    mesh.count = own.length;
  }
  const lenses = add(models.lens, Math.max(1, heads.length));
  lenses.count = heads.length;
  const colours: Record<Light, Color> = { red: new Color("#ff2a1a"), amber: new Color("#ffb01f"), green: new Color("#17e08a") };
  lenses.setColorAt(0, colours.red);
  const canWalk = (ways: readonly Way[]): boolean => ways.every(({ node, dx, dz }) => traffic.canWalk(node, dx, dz));
  return {
    canCross: (crossing) => canWalk(waysOf.get(crossing) ?? []),
    step: () => {
      heads.forEach(({ place, ways, x, y, z, turn, scale }, i) => {
        const light = place !== "walk" ? traffic.lightAt(ways[0].node, ways[0].dx, ways[0].dz) : canWalk(ways) ? "green" : "red";
        lenses.setMatrixAt(i, setPose(matrix, x, y + GREEN_AT_M[place] + LENS_STEP_M[place] * (place === "walk" ? Number(light === "red") : STEPS_UP[light]), z, turn, scale));
        lenses.setColorAt(i, colours[light]);
      });
      lenses.instanceMatrix.needsUpdate = true;
      if (lenses.instanceColor) lenses.instanceColor.needsUpdate = true;
    },
  };
}
