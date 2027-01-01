import type { Building } from "./cityData";
import { isInside } from "./geometry";

const CELL_M = 50;

/** Finds the height of the highest roof above a point, or null where the sky is open. A tower may stand inside the wider outline of its lower floors. `margin` widens the search around the point. */
export function createRoofFinder(buildings: readonly Building[]): (x: number, z: number, margin?: number) => number | null {
  const cells = new Map<string, Building[]>();
  for (const building of buildings) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < building.ring.length; i += 2) {
      minX = Math.min(minX, building.ring[i]); maxX = Math.max(maxX, building.ring[i]);
      minZ = Math.min(minZ, building.ring[i + 1]); maxZ = Math.max(maxZ, building.ring[i + 1]);
    }
    for (let column = Math.floor(minX / CELL_M); column <= Math.floor(maxX / CELL_M); column++) {
      for (let row = Math.floor(minZ / CELL_M); row <= Math.floor(maxZ / CELL_M); row++) {
        const key = `${column}/${row}`, cell = cells.get(key);
        if (cell) cell.push(building);
        else cells.set(key, [building]);
      }
    }
  }
  // The highest first, so that the first one found is the one that counts.
  for (const cell of cells.values()) cell.sort((a, b) => b.ground + b.height - a.ground - a.height);
  const roofOver = (x: number, z: number): number | null => {
    const building = cells.get(`${Math.floor(x / CELL_M)}/${Math.floor(z / CELL_M)}`)?.find(({ ring, holes }) => isInside(ring, x, z) && !holes.some((hole) => isInside(hole, x, z)));
    return building ? building.ground + building.height : null;
  };
  return (x, z, margin = 0) => {
    const here = roofOver(x, z);
    if (here !== null || margin === 0) return here;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const beside = roofOver(x + dx * margin, z + dz * margin);
      if (beside !== null) return beside;
    }
    return null;
  };
}
