import type { City } from "../data/cityData";
import { randomFrom } from "../data/random";
import { createPlatformFinder } from "../scene/lightRail";
import { poseAt } from "../scene/markings";

/** Somewhere that people wait: beside a bus stop, or on a platform at one stop of one track. */
export interface Place {
  kind: "bus" | "tram"; x: number; z: number;
  /** For a bus stop its number in the data; for a platform the rail and the stop along it. */
  stop: number; rail: number;
  /** Where people can stand, in the order in which they fill up. `turn` faces what they wait for. */
  spots: readonly { x: number; z: number; turn: number }[];
  /** For a platform: a step from here towards the platform. */
  dx: number; dz: number;
  /** Both ends of a platform, where people get down to the street. */
  ends: readonly (readonly [x: number, z: number])[];
}

/** A platform belongs to the track that its edge is this near to. */
const EDGE_REACH_M = 4.5;
const SPOT_EVERY_M = 2.3;
/** People keep this far from the edge of a platform, and from its back. */
const EDGE_M = 0.85, BACK_M = 0.45;
/** Shelters stand at these shares of a platform, see `platformShelters`. Before them only the front is free. */
const SHELTERS = [0.3, 0.7], SHELTER_HALF_M = 3.2, SHELTER_DEEP_M = 2.1;
/** Legs swing with the place that a figure is at, see surroundings.ts. At these places both feet are side by side. */
const STILL_M = Math.PI / 4;
const still = (x: number, z: number): number => Math.round((x + z) / STILL_M) * STILL_M - z;

interface Edge { at: readonly [number, number][]; /** Towards the back of the platform. */ inward: readonly [number, number][]; wide: number }

export function planPlaces(city: Pick<City, "street">, isFree: (x: number, z: number) => boolean): Place[] {
  const { street } = city, platformAt = createPlatformFinder(city), random = randomFrom("places"), places: Place[] = [];
  const edges = street.platforms.flatMap(({ inner, outer }): Edge[] => {
    const rows = Array.from({ length: inner.length / 2 }, (_, i) => [inner[i * 2], inner[i * 2 + 1], outer[i * 2], outer[i * 2 + 1]] as const), middle = rows[rows.length >> 1];
    const wide = Math.hypot(middle[2] - middle[0], middle[3] - middle[1]);
    const inward = rows.map(([ax, az, bx, bz]): [number, number] => { const long = Math.hypot(bx - ax, bz - az) || 1; return [(bx - ax) / long, (bz - az) / long]; });
    return [{ at: rows.map(([x, z]) => [x, z]), inward, wide }, { at: rows.map(([, , x, z]) => [x, z]), inward: inward.map(([x, z]) => [-x, -z]), wide }];
  });
  street.rails.forEach((line, rail) => street.railStops[rail].forEach((along, stop) => {
    const { x, z } = poseAt(line, along);
    let best: Edge | null = null, least = EDGE_REACH_M;
    for (const edge of edges) {
      const far = Math.min(...edge.at.slice(1).map(([bx, bz], i) => {
        const [ax, az] = edge.at[i], dx = bx - ax, dz = bz - az, share = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        return Math.hypot(ax + dx * share - x, az + dz * share - z);
      }));
      if (far < least) [best, least] = [edge, far];
    }
    if (!best) return;
    const { at, inward, wide } = best, corner = at.flat(), length = at.slice(1).reduce((sum, [bx, bz], i) => sum + Math.hypot(bx - at[i][0], bz - at[i][1]), 0), line2 = Float32Array.from(corner);
    const [ix, iz] = inward[inward.length >> 1], spots: Place["spots"][number][] = [];
    for (let on = length * 0.09; on < length * 0.91; on += SPOT_EVERY_M) {
      const isSheltered = SHELTERS.some((share) => Math.abs(share * length - on) < SHELTER_HALF_M), back = isSheltered ? wide - SHELTER_DEEP_M : wide - BACK_M;
      const deep = EDGE_M + random() * Math.max(0, Math.min(back, 2.6) - EDGE_M), { x: ex, z: ez } = poseAt(line2, on + random() * 0.9), px = ex + ix * deep, pz = ez + iz * deep, sx = still(px, pz);
      // The step to a still place is left out where it would lead to an edge.
      if ((sx - ex) * ix + (pz - ez) * iz > EDGE_M - 0.25 && platformAt(sx + ix * 0.25, pz + iz * 0.25) !== null) spots.push({ x: sx, z: pz, turn: Math.atan2(-iz, -ix) + (random() - 0.5) * 1.1 });
    }
    places.push({ kind: "tram", x: poseAt(line2, length / 2).x, z: poseAt(line2, length / 2).z, stop, rail, dx: ix, dz: iz, spots: shuffled(spots, random), ends: [1, length - 1].map((on) => { const { x: ex, z: ez } = poseAt(line2, on); return [ex + (ix * wide) / 2, ez + (iz * wide) / 2] as const; }) });
  }));
  street.stops.forEach(({ x, z, turn }, stop) => {
    const fx = Math.cos(turn), fz = Math.sin(turn), spots: Place["spots"][number][] = [];
    // In front of the shelter and beside it, clear of its sign.
    for (const [ahead, aside] of [[0.55, 0.3], [0.6, 1.4], [0.5, -0.9], [0.7, 2.9], [-0.2, 3.1], [0.6, -1.8], [0.1, -3.5], [0.7, 4], [-0.3, 4.3], [0.6, -4.3]]) {
      const px = x + fx * ahead - fz * aside, pz = z + fz * ahead + fx * aside, sx = still(px, pz);
      if (isFree(sx, pz)) spots.push({ x: sx, z: pz, turn: turn + (random() - 0.5) * 1.3 });
    }
    if (spots.length > 0) places.push({ kind: "bus", x, z, stop, rail: -1, dx: 0, dz: 0, spots, ends: [] });
  });
  return places;
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  return items.map((item) => ({ item, luck: random() })).sort((a, b) => a.luck - b.luck).map(({ item }) => item);
}
