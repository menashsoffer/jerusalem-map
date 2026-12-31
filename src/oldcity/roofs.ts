import type { Building } from "../data/cityData";
import { distanceToLine, isInside } from "../data/geometry";
import { randomFrom } from "../data/random";
import { buildOldRoof } from "./oldRoof";
import type { Shape, Spot } from "./shapeList";
import type { Stand } from "./draw";

/** The outer wall of the Old City in broad strokes, for asking what lies inside it. */
const WALLS = new Float32Array([823, 508, 839, 419, 882, 402, 991, 337, 1051, 334, 1200, 188, 1278, 128, 1382, 46, 1520, 15, 1660, -22, 1791, -65, 1872, -84, 1891, 114, 1900, 299, 1947, 767, 1778, 821, 1778, 882, 1580, 914, 1453, 1068, 1293, 1118, 1101, 1120, 1018, 1118, 1008, 789, 995, 710]);
export const isInOldCity = (x: number, z: number): boolean => isInside(WALLS, x, z);

/** Beyond this a roof belongs to a public building, which has a shape of its own. */
const LARGEST_M2 = 700, TALLEST_M = 16;

/** The low stone domes of an old house, or none. They stand only where the roof is wide enough around them. */
export function domesOf(building: Building): { shapes: readonly Shape[]; stand: Stand } | null {
  const { ring, holes, centre } = building;
  if (building.hip || holes.length > 0 || building.areaM2 > LARGEST_M2 || building.height > TALLEST_M || !isInOldCity(centre.x, centre.z)) return null;
  // The longest side gives the direction of the roof.
  let along: readonly [number, number] = [1, 0], longest = 0;
  for (let i = 0; i < ring.length; i += 2) {
    const dx = ring[(i + 2) % ring.length] - ring[i], dz = ring[(i + 3) % ring.length] - ring[i + 1], length = Math.hypot(dx, dz);
    if (length > longest) [longest, along] = [length, [dx / length, dz / length]];
  }
  const [ax, az] = along, across: number[] = [], down: number[] = [];
  for (let i = 0; i < ring.length; i += 2) {
    across.push(ring[i] * ax + ring[i + 1] * az);
    down.push(-ring[i] * az + ring[i + 1] * ax);
  }
  const from = Math.min(...across), out = Math.min(...down), wide = Math.max(...across) - from, deep = Math.max(...down) - out;
  if (Math.min(wide, deep) < 5) return null;
  const stand: Stand = { x: from * ax - out * az, y: building.ground + building.height, z: from * az + out * ax, along };
  const seed = Math.floor(randomFrom(`dome ${building.id}`)() * 1e9);
  const edge = Float32Array.from([...ring, ring[0], ring[1]]);
  const isOnRoof = ([along, down]: Spot, radius: number): boolean => {
    const reach = radius + 0.4, x = stand.x + ax * along - az * down, z = stand.z + az * along + ax * down;
    return isInside(ring, x, z) && distanceToLine(edge, x, z) >= reach;
  };
  // The roof has a parapet already, so only the domes are taken.
  const domes = buildOldRoof({ wide, deep, seed, detail: "low" }).filter((shape) => shape.kind === "turned"), shapes = domes.filter(({ middle, profile }) => isOnRoof(middle, profile[0][0]));
  if (shapes.length === 0 && domes.length > 0) {
    // On an uneven roof the dome moves to the middle and shrinks until it fits.
    const [dome] = domes, dx = centre.x - stand.x, dz = centre.z - stand.z, middle: Spot = [dx * ax + dz * az, dz * ax - dx * az], share = [1, 0.8, 0.65, 0.5].find((size) => dome.profile[0][0] * size > 1.1 && isOnRoof(middle, dome.profile[0][0] * size));
    if (share !== undefined) shapes.push({ ...dome, middle, profile: dome.profile.map(([radius, up]) => [radius * share, up * share] as const) });
  }
  return shapes.length > 0 ? { shapes, stand } : null;
}

/** Tells whether something on a roof that takes up `room` metres around its middle would touch a dome. */
export function createDomeFinder(): (building: Building, x: number, z: number, room: number) => boolean {
  const known = new Map<Building, readonly { x: number; z: number; radius: number }[]>();
  return (building, x, z, room) => {
    let domes = known.get(building);
    if (!domes) {
      const found = domesOf(building);
      domes = found ? found.shapes.flatMap((shape) => {
        if (shape.kind !== "turned") return [];
        const { stand: { x: x0, z: z0, along: [ax, az] } } = found, [along, down] = shape.middle;
        return [{ x: x0 + ax * along - az * down, z: z0 + az * along + ax * down, radius: shape.profile[0][0] }];
      }) : [];
      known.set(building, domes);
    }
    return domes.some((dome) => Math.hypot(dome.x - x, dome.z - z) < dome.radius + room);
  };
}
