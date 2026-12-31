import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, TubeGeometry, Vector3 } from "three";
import type { City } from "../data/cityData";
import { poseAt } from "./markings";
import type { Placement } from "./scatter";
import type { Surroundings } from "./surroundings";
import { groundAt } from "./terrain";
import { WIRE_M } from "./tram";

const MAST_EVERY_M = 38;
const MAST_SIDE_M = 2.6;
const GROUND_LIFT_M = 0.2;
/** The floor of the trams is low: from a platform it is a small step. */
const PLATFORM_M = 0.5;
const WIRE_THICK_M = 0.018;

/** The two long tracks of the line. */
const longTracks = (city: City): { line: Float32Array; length: number }[] => city.street.rails.map((line) => {
  let length = 0;
  for (let i = 0; i + 3 < line.length; i += 2) length += Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]);
  return { line, length };
}).filter(({ length }) => length > 500);

/** Masts beside the first track. Their places are for looks; the arm reaches over both tracks. */
export function railMasts(city: City): Placement[] {
  const [first] = longTracks(city), masts: Placement[] = [];
  if (!first) return masts;
  for (let at = 10; at < first.length; at += MAST_EVERY_M) {
    const { x, z, dx, dz } = poseAt(first.line, at), px = x - dz * MAST_SIDE_M, pz = z + dx * MAST_SIDE_M;
    masts.push({ x: px, y: groundAt(city.terrain, px, pz) + GROUND_LIFT_M, z: pz, turn: Math.atan2(-dx, dz) });
  }
  return masts;
}

/** Two shelters on each platform, facing the track. */
export function platformShelters(city: City): Placement[] {
  return city.street.platforms.flatMap(({ inner, outer }) => [0.3, 0.7].map((share) => {
    const i = Math.round(share * (inner.length / 2 - 1)) * 2, dx = inner[i] - outer[i], dz = inner[i + 1] - outer[i + 1], wide = Math.hypot(dx, dz) || 1;
    const x = outer[i] + (dx / wide) * 1.1, z = outer[i + 1] + (dz / wide) * 1.1;
    return { x, y: groundAt(city.terrain, x, z) + PLATFORM_M + 0.02, z, turn: Math.atan2(dz, dx) };
  }));
}

/** How high above the ground people stand on a platform. Null beside it. */
export function createPlatformFinder(city: Pick<City, "street">): (x: number, z: number) => number | null {
  const all = city.street.platforms.map(({ inner, outer }) => {
    const ring: [number, number][] = [];
    for (let i = 0; i < inner.length; i += 2) ring.push([inner[i], inner[i + 1]]);
    for (let i = outer.length - 2; i >= 0; i -= 2) ring.push([outer[i], outer[i + 1]]);
    const xs = ring.map(([x]) => x), zs = ring.map(([, z]) => z);
    return { ring, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  });
  return (x, z) => all.some(({ ring, minX, maxX, minZ, maxZ }) => {
    if (x < minX || x > maxX || z < minZ || z > maxZ) return false;
    let isIn = false;
    for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[k];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) isIn = !isIn;
    }
    return isIn;
  }) ? PLATFORM_M : null;
}

/** Platforms at their mapped places, with a pale edge at the track. */
function platforms(city: City): BufferGeometry {
  const position: number[] = [], colour: number[] = [], paint = (shade: readonly number[], ...corners: number[][]): void => {
    const [a, b, c, d] = corners;
    for (const corner of [a, b, c, c, b, d]) { position.push(...corner); colour.push(...shade); }
  };
  const TOP = [0.62, 0.58, 0.51], EDGE = [0.88, 0.86, 0.8], FACE = [0.5, 0.47, 0.42];
  for (const { inner, outer } of city.street.platforms) {
    const count = inner.length / 2, rows = Array.from({ length: count }, (_, i) => {
      const [ax, az, bx, bz] = [inner[i * 2], inner[i * 2 + 1], outer[i * 2], outer[i * 2 + 1]], wide = Math.hypot(bx - ax, bz - az) || 1;
      const at = (reach: number, lift: number): number[] => {
        const x = ax + ((bx - ax) / wide) * reach, z = az + ((bz - az) / wide) * reach;
        return [x, groundAt(city.terrain, x, z) + lift, z];
      };
      // The ends slope down to the street.
      const top = i === 0 || i === count - 1 ? GROUND_LIFT_M + 0.02 : PLATFORM_M;
      return { foot: at(0, 0), edge: at(0, top), line: at(0.35, top), back: at(wide, top), ground: at(wide, 0) };
    });
    for (let i = 1; i < count; i++) {
      const a = rows[i - 1], b = rows[i];
      paint(FACE, a.foot, b.foot, a.edge, b.edge);
      paint(EDGE, a.edge, b.edge, a.line, b.line);
      paint(TOP, a.line, b.line, a.back, b.back);
      paint(FACE, a.back, b.back, a.ground, b.ground);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colour, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Platforms and the wire above each track. */
export function createLightRail(city: City, surroundings: Surroundings): Group {
  const group = new Group(), stone = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: 2 }), dark = new MeshStandardMaterial({ color: "#2f3335", roughness: 0.6 });
  surroundings.apply(stone);
  const floor = new Mesh(platforms(city), stone);
  floor.receiveShadow = true;
  group.add(floor);
  for (const { line, length } of longTracks(city)) {
    const points: Vector3[] = [];
    for (let at = 0; at <= length; at += MAST_EVERY_M / 4) {
      const { x, z } = poseAt(line, at);
      points.push(new Vector3(x, groundAt(city.terrain, x, z) + GROUND_LIFT_M + WIRE_M, z));
    }
    const wire = new Mesh(new TubeGeometry(new CatmullRomCurve3(points), points.length * 2, WIRE_THICK_M, 3), dark);
    group.add(wire);
  }
  return group;
}
