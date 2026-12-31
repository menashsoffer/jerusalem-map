import { BufferGeometry, Float32BufferAttribute, Mesh, type MeshStandardMaterial } from "three";
import type { City } from "../data/cityData";
import { outsideAlleys, type Alley } from "../oldcity/alleys";
import { densify } from "./streets";
import { groundAt } from "./terrain";

/** Heights and widths are typical values; the lines themselves are mapped. */
const SIZES = { wall: { height: 1.7, thick: 0.35 }, fence: { height: 1.4, thick: 0.08 } };

/** Garden walls and fences. The wall of the Old City is a landmark, see src/landmarks/oldCity.ts. */
export function createWalls(city: City, stone: MeshStandardMaterial, alleys: readonly Alley[] = []): Mesh {
  const position: number[] = [], normal: number[] = [], uv: number[] = [];
  const block = (ax: number, az: number, bx: number, bz: number, half: number, bottomA: number, bottomB: number, topA: number, topB: number): void => {
    const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
    if (length < 0.02) return;
    const nx = -dz / length, nz = dx / length;
    const face = (corners: readonly (readonly [number, number, number])[], n: readonly number[], along: readonly number[]): void => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const [x, y, z] = corners[i];
        position.push(x, y, z);
        normal.push(n[0], n[1], n[2]);
        uv.push(along[i], n[1] === 0 ? y : along[(i + 1) % 4]);
      }
    };
    const start = ax * nz - az * nx, ends = [start, start + length, start + length, start];
    for (const side of [1, -1]) {
      const ox = nx * half * side, oz = nz * half * side;
      const quad = [[ax + ox, bottomA, az + oz], [bx + ox, bottomB, bz + oz], [bx + ox, topB, bz + oz], [ax + ox, topA, az + oz]] as const;
      face(side === 1 ? quad : [quad[1], quad[0], quad[3], quad[2]], [nx * side, 0, nz * side], ends);
    }
    face([[ax + nx * half, topA, az + nz * half], [bx + nx * half, topB, bz + nz * half], [bx - nx * half, topB, bz - nz * half], [ax - nx * half, topA, az - nz * half]], [0, 1, 0], ends);
    for (const [x, z, bottom, top, sign] of [[ax, az, bottomA, topA, -1], [bx, bz, bottomB, topB, 1]]) {
      const [p, q] = [-half * sign, half * sign].map((across) => [x - nx * across, z - nz * across]);
      face([[p[0], bottom, p[1]], [q[0], bottom, q[1]], [q[0], top, q[1]], [p[0], top, p[1]]].reverse() as [number, number, number][], [(dx / length) * sign, 0, (dz / length) * sign], [0, half * 2, half * 2, 0]);
    }
  };
  for (const { kind, line } of city.street.walls.flatMap((wall) => (alleys.length > 0 ? outsideAlleys(wall.line, alleys).map((line) => ({ ...wall, line })) : wall))) {
    if (kind === "city_wall") continue;
    const { height, thick } = SIZES[kind], points = densify(line, 6);
    for (let i = 0; i + 3 < points.length; i += 2) {
      const [ax, az, bx, bz] = points.subarray(i, i + 4), groundA = groundAt(city.terrain, ax, az), groundB = groundAt(city.terrain, bx, bz);
      block(ax, az, bx, bz, thick / 2, groundA - 1, groundB - 1, groundA + height, groundB + height);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new Float32BufferAttribute(new Float32Array(position.length).fill(0.92), 3));
  const mesh = new Mesh(geometry, stone);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
