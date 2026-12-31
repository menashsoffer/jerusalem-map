import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from "three";
import type { Rect } from "../data/areas";
import type { Plate, Terrain } from "../data/cityData";
import { isInside } from "../data/geometry";

const plateLevel = ({ level, from, by }: Plate, x: number, z: number): number => level + (x - from[0]) * by[0] + (z - from[1]) * by[1];

/** Ground level at a point. Uses the same triangles as the mesh, so nothing floats. */
export function groundAt(terrain: Terrain, x: number, z: number): number {
  const { heights, cols, rows, step, plates } = terrain;
  for (let i = plates.length - 1; i >= 0; i--) {
    const plate = plates[i];
    if (x > plate.minX && x < plate.maxX && z > plate.minZ && z < plate.maxZ && isInside(plate.ring, x, z)) return plateLevel(plate, x, z);
  }
  const column = Math.min(Math.max((x - terrain.minX) / step, 0), cols - 1.001);
  const row = Math.min(Math.max((z - terrain.minZ) / step, 0), rows - 1.001);
  const c = Math.floor(column), r = Math.floor(row);
  const right = column - c, down = row - r;
  const at = r * cols + c;
  const topLeft = heights[at], topRight = heights[at + 1], bottomLeft = heights[at + cols], bottomRight = heights[at + cols + 1];
  return right + down <= 1
    ? topLeft + (topRight - topLeft) * right + (bottomLeft - topLeft) * down
    : bottomRight + (bottomLeft - bottomRight) * (1 - right) + (topRight - bottomRight) * (1 - down);
}

export function terrainSize(terrain: Terrain): { width: number; depth: number } {
  return { width: (terrain.cols - 1) * terrain.step, depth: (terrain.rows - 1) * terrain.step };
}

export const groundRect = (terrain: Terrain): Rect => {
  const { width, depth } = terrainSize(terrain);
  return { minX: terrain.minX, minZ: terrain.minZ, maxX: terrain.minX + width, maxZ: terrain.minZ + depth };
};

/** `lift` raises a copy of the ground a little, for layers drawn on top of it. */
export function terrainGeometry(terrain: Terrain, lift = 0): BufferGeometry {
  const { cols, rows, step, heights, plates } = terrain, { width, depth } = terrainSize(terrain);
  // Stairs are drawn by the landmark they belong to.
  const tops = plates.filter(({ name }) => name !== "stairs").map(({ ring, level }) => {
    const corners = Array.from({ length: ring.length / 2 }, (_, i) => new Vector2(ring[i * 2], ring[i * 2 + 1]));
    // The triangulation may turn the list around, so the corners are read after it.
    const triangles = ShapeUtils.triangulateShape(corners, []);
    return { level, corners, triangles };
  });
  const grid = cols * rows, count = grid + tops.reduce((sum, { corners }) => sum + corners.length, 0), cells = (cols - 1) * (rows - 1) * 6;
  const position = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const index = new Uint32Array(cells + tops.reduce((sum, { triangles }) => sum + triangles.length * 3, 0));
  for (let r = 0, i = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, i++) {
      position.set([terrain.minX + c * step, heights[i] + lift, terrain.minZ + r * step], i * 3);
      uv.set([c / (cols - 1), 1 - r / (rows - 1)], i * 2);
    }
  }
  for (let r = 0, i = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++, i += 6) {
      const a = r * cols + c, b = a + 1, below = a + cols;
      index.set([a, below, b, b, below, below + 1], i);
    }
  }
  let corner = grid, at = cells;
  for (const { level, corners, triangles } of tops) {
    corners.forEach(({ x, y: z }, i) => {
      position.set([x, level + lift, z], (corner + i) * 3);
      uv.set([(x - terrain.minX) / width, 1 - (z - terrain.minZ) / depth], (corner + i) * 2);
    });
    for (const [a, b, c] of triangles) {
      const [p, q, r] = [corners[a], corners[b], corners[c]], facesUp = (q.y - p.y) * (r.x - p.x) - (q.x - p.x) * (r.y - p.y) > 0;
      index.set([corner + a, corner + (facesUp ? b : c), corner + (facesUp ? c : b)], at);
      at += 3;
    }
    corner += corners.length;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeVertexNormals();
  return geometry;
}
