import type { City } from "./cityData";
import { terrainSize } from "../scene/terrain";

/** Tells whether a place is on the asphalt, from a picture of all road surfaces with one dot for each square metre. */
export function createRoadFinder(city: City): (x: number, z: number) => boolean {
  const { minX, minZ } = city.terrain, { width, depth } = terrainSize(city.terrain), cols = Math.ceil(width), rows = Math.ceil(depth);
  const dots = new Uint8Array(cols * rows);
  for (const { xz, index } of city.street.surfaces.asphalt) {
    for (let i = 0; i < index.length; i += 3) {
      const [ax, az, bx, bz, cx, cz] = [index[i], index[i + 1], index[i + 2]].flatMap((corner) => [xz[corner * 2] - minX, xz[corner * 2 + 1] - minZ]);
      const whole = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (whole === 0) continue;
      for (let row = Math.max(0, Math.floor(Math.min(az, bz, cz))); row <= Math.min(rows - 1, Math.max(az, bz, cz)); row++) {
        for (let column = Math.max(0, Math.floor(Math.min(ax, bx, cx))); column <= Math.min(cols - 1, Math.max(ax, bx, cx)); column++) {
          const x = column + 0.5, z = row + 0.5;
          const b = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / whole, c = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / whole;
          if (b >= 0 && c >= 0 && b + c <= 1) dots[row * cols + column] = 1;
        }
      }
    }
  }
  return (x, z) => {
    const column = Math.floor(x - minX), row = Math.floor(z - minZ);
    return column >= 0 && row >= 0 && column < cols && row < rows && dots[row * cols + column] === 1;
  };
}

const TRACK_CELL_M = 0.5;
/** Half a tram and a little air. */
const TRACK_HALF_M = 1.6;

/** Tells whether a tram would touch someone who stands here. */
export function createTrackFinder(city: City): (x: number, z: number) => boolean {
  const cells = new Set<string>(), reach = Math.ceil(TRACK_HALF_M / TRACK_CELL_M);
  for (const line of city.street.rails) {
    for (let i = 0; i + 3 < line.length; i += 2) {
      const count = Math.max(1, Math.ceil(Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]) / TRACK_CELL_M));
      for (let step = 0; step <= count; step++) {
        const column = Math.round((line[i] + ((line[i + 2] - line[i]) * step) / count) / TRACK_CELL_M), row = Math.round((line[i + 1] + ((line[i + 3] - line[i + 1]) * step) / count) / TRACK_CELL_M);
        for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) if (Math.hypot(a, b) * TRACK_CELL_M <= TRACK_HALF_M) cells.add(`${column + a}/${row + b}`);
      }
    }
  }
  return (x, z) => cells.has(`${Math.round(x / TRACK_CELL_M)}/${Math.round(z / TRACK_CELL_M)}`);
}
