import { Color, InstancedMesh, Matrix4, Vector3, type BufferGeometry, type Material } from "three";
import type { InView } from "./inView";

export interface Placement { x: number; y: number; z: number; /** Angle of the front in the x-z plane. */ turn: number; scale?: number; colour?: string }

export interface Level { geometry: BufferGeometry; material: Material; /** Shown up to this distance from the eye. */ reachM: number; castShadow?: boolean }

export interface Scatter {
  meshes: readonly InstancedMesh[];
  /** Chooses what is near enough to be drawn, and roughly in view: with `seen` only what is in the picture, without it also what may throw a shadow into it. */
  update(eye: Vector3, looking: Vector3, reachShare: number, seen: InView | null): void;
}

const CELL_M = 60;
/** Cells outside this cone around the line of sight are left out, unless they are right here and can cast a shadow into view. */
const CONE = Math.cos((64 * Math.PI) / 180);
const ALWAYS_M = 75;
/** Half the diagonal of a cell, and room for what is high above or below its first thing. */
const CELL_BALL_M = CELL_M * 0.71 + 25;
/** Wind and walking legs move a shape a little out of its ball. */
const BALL_SHARE = 1.15;
/** Things right here are always drawn, because one step brings them into the picture. */
const HERE_M = 10;

export function setPose(matrix: Matrix4, x: number, y: number, z: number, turn: number, scale = 1, pitch = 0): Matrix4 {
  const c = Math.cos(turn), s = Math.sin(turn), up = Math.sin(pitch), flat = Math.cos(pitch);
  // Columns: forward, up, right. Forward is (cos, sin) in the x-z plane.
  return matrix.set(
    c * flat * scale, -c * up * scale, -s * scale, x,
    up * scale, flat * scale, 0, y,
    s * flat * scale, -s * up * scale, c * scale, z,
    0, 0, 0, 1,
  );
}

/** Thousands of equal objects of which only the near ones are drawn, in one or more levels of detail. */
export function createScatter(placements: readonly Placement[], levels: readonly Level[]): Scatter {
  const cells = new Map<string, { x: number; z: number; items: number[] }>();
  placements.forEach(({ x, z }, i) => {
    const column = Math.floor(x / CELL_M), row = Math.floor(z / CELL_M), key = `${column}/${row}`;
    const cell = cells.get(key) ?? { x: (column + 0.5) * CELL_M, z: (row + 0.5) * CELL_M, items: [] };
    cell.items.push(i);
    cells.set(key, cell);
  });
  const matrices = new Float32Array(placements.length * 16), colours = new Float32Array(placements.length * 3).fill(1);
  const matrix = new Matrix4(), colour = new Color();
  placements.forEach((item, i) => {
    setPose(matrix, item.x, item.y, item.z, item.turn, item.scale).toArray(matrices, i * 16);
    if (item.colour) colour.set(item.colour).toArray(colours, i * 3);
  });
  const isTinted = placements.some((item) => item.colour);
  const meshes = levels.map(({ geometry, material, castShadow = false }) => {
    const mesh = new InstancedMesh(geometry, material, Math.max(1, placements.length));
    if (isTinted) mesh.setColorAt(0, colour);
    mesh.count = 0;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  });
  const balls = levels.map(({ geometry }) => {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const { center, radius } = geometry.boundingSphere ?? { center: new Vector3(), radius: 0 };
    return { centre: center, radius: radius * BALL_SHARE };
  });
  return {
    meshes,
    update: (eye, looking, reachShare, seen) => {
      const counts = levels.map(() => 0);
      for (const cell of cells.values()) {
        const distance = Math.hypot(Math.max(0, Math.abs(cell.x - eye.x) - CELL_M / 2), eye.y - placements[cell.items[0]].y, Math.max(0, Math.abs(cell.z - eye.z) - CELL_M / 2));
        const ox = cell.x - eye.x, oy = placements[cell.items[0]].y - eye.y, oz = cell.z - eye.z;
        if (distance > ALWAYS_M && ox * looking.x + oy * looking.y + oz * looking.z < CONE * Math.hypot(ox, oy, oz) - CELL_M / 2) continue;
        const level = levels.findIndex(({ reachM }) => distance < reachM * reachShare);
        if (level < 0) continue;
        if (seen && distance > HERE_M && !seen.sees(cell.x, placements[cell.items[0]].y, cell.z, CELL_BALL_M)) continue;
        const mesh = meshes[level], into = mesh.instanceMatrix.array as Float32Array, tint = mesh.instanceColor?.array as Float32Array | undefined;
        if (seen) {
          counts[level] = seen.pack(matrices, tint ? colours : null, cell.items, cell.items.length, balls[level].centre, balls[level].radius, HERE_M, into, tint ?? null, counts[level]);
          continue;
        }
        for (const i of cell.items) {
          into.set(matrices.subarray(i * 16, i * 16 + 16), counts[level] * 16);
          tint?.set(colours.subarray(i * 3, i * 3 + 3), counts[level] * 3);
          counts[level] += 1;
        }
      }
      meshes.forEach((mesh, level) => {
        mesh.count = counts[level];
        // Only the used part goes to the graphics card; the whole buffer holds the entire city.
        for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
          if (!attribute || counts[level] === 0) continue;
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, counts[level] * attribute.itemSize);
          attribute.needsUpdate = true;
        }
      });
    },
  };
}
