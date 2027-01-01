/** The areas that the map is made of, as tools/areas.py cuts them. The first one is on screen at the start, the others follow. See docs/areas.md. */
export interface Area {
  name: string;
  /** Folder of its files under data/. */
  folder: string;
  /** Ground in metres: x east, z south. Grounds touch and do not overlap. */
  ground: Rect;
  /** Size of its files, because the server sends JSON without a length. */
  bytes: number;
}
export interface Rect { minX: number; minZ: number; maxX: number; maxZ: number }

export const AREAS: readonly [Area, ...Area[]] = [
  { name: "center", folder: "", ground: { minX: -1297, minZ: -1214, maxX: 1303, maxZ: 1226 }, bytes: 5766727 },
  { name: "old-city", folder: "old-city/", ground: { minX: 1303, minZ: -234, maxX: 2263, maxZ: 1346 }, bytes: 1558354 },
];

/** The lowest ground of all areas, in metres above the sea. */
export const LOWEST_M = 638;

export const unionOf = (rects: readonly Rect[]): Rect => ({
  minX: Math.min(...rects.map(({ minX }) => minX)), minZ: Math.min(...rects.map(({ minZ }) => minZ)),
  maxX: Math.max(...rects.map(({ maxX }) => maxX)), maxZ: Math.max(...rects.map(({ maxZ }) => maxZ)),
});

export const distanceTo = ({ minX, minZ, maxX, maxZ }: Rect, x: number, z: number): number => Math.hypot(Math.max(minX - x, x - maxX, 0), Math.max(minZ - z, z - maxZ, 0));

/** The point that the eye looks at from above stays this far from the edge of the map, in metres. */
export const EDGE_M = 150;

/**
 * The nearest place that is at least `margin` metres inside the map. Where two areas touch there is no edge, so one can cross.
 */
export function keepInside(rects: readonly Rect[], x: number, z: number, margin: number): { x: number; z: number } {
  const inner = rects.map((rect) => ({ minX: rect.minX + margin, minZ: rect.minZ + margin, maxX: rect.maxX - margin, maxZ: rect.maxZ - margin }));
  // A bridge over each border that two areas share.
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const [a, b] = [rects[i], rects[j]], minX = Math.max(a.minX, b.minX), maxX = Math.min(a.maxX, b.maxX), minZ = Math.max(a.minZ, b.minZ), maxZ = Math.min(a.maxZ, b.maxZ);
    if (minX === maxX && maxZ - minZ > margin * 2) inner.push({ minX: minX - margin, maxX: maxX + margin, minZ: minZ + margin, maxZ: maxZ - margin });
    if (minZ === maxZ && maxX - minX > margin * 2) inner.push({ minX: minX + margin, maxX: maxX - margin, minZ: minZ - margin, maxZ: maxZ + margin });
  }
  let best = { x, z }, distance = Infinity;
  for (const rect of inner) {
    const away = distanceTo(rect, x, z);
    if (away >= distance) continue;
    distance = away;
    best = { x: Math.min(Math.max(x, rect.minX), rect.maxX), z: Math.min(Math.max(z, rect.minZ), rect.maxZ) };
  }
  return best;
}
