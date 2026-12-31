/** Is the point inside the outline? `ring` holds x, z pairs. */
export function isInside(ring: Float32Array, x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const crosses = ring[i + 1] > z !== ring[j + 1] > z;
    if (crosses && x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) inside = !inside;
  }
  return inside;
}

/** Shortest distance from a point to a line made of x, z pairs. */
export function distanceToLine(line: Float32Array, x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const dx = line[i + 2] - line[i], dz = line[i + 3] - line[i + 1];
    const along = Math.min(1, Math.max(0, ((x - line[i]) * dx + (z - line[i + 1]) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - line[i] - dx * along, z - line[i + 1] - dz * along));
  }
  return best;
}
