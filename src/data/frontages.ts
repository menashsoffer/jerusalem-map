import type { City } from "./cityData";
import { createRoofFinder } from "./roofs";

/** A wall of a building that looks onto a street with nothing in between. */
export interface Frontage { /** Number of the corner of the outline where the wall starts. */ wall: number; street: string; isPedestrian: boolean }

const CELL_M = 40;
const REACH_M = 22;
/** Shorter walls are corners and niches. */
const SHORTEST_M = 3;
/** The street has to lie before the wall and not beside it. */
const AHEAD = 0.45;
const HOME_PULL = 0.4;

interface Piece { ax: number; az: number; bx: number; bz: number; name: string; isPedestrian: boolean }

/** For every building, the walls that face a named street. Read from the map, so it holds for shops, signs and doors alike. */
export function findFrontages(city: City): readonly (readonly Frontage[])[] {
  const roofAt = createRoofFinder(city.buildings), cells = new Map<string, Piece[]>();
  for (const { kind, name, line } of city.lines) {
    if (kind === "rail" || !name) continue;
    for (let i = 0; i + 3 < line.length; i += 2) {
      const piece = { ax: line[i], az: line[i + 1], bx: line[i + 2], bz: line[i + 3], name, isPedestrian: kind === "walk" };
      for (let column = Math.floor((Math.min(piece.ax, piece.bx) - REACH_M) / CELL_M); column <= Math.floor((Math.max(piece.ax, piece.bx) + REACH_M) / CELL_M); column++) {
        for (let row = Math.floor((Math.min(piece.az, piece.bz) - REACH_M) / CELL_M); row <= Math.floor((Math.max(piece.az, piece.bz) + REACH_M) / CELL_M); row++) {
          const key = `${column}/${row}`, cell = cells.get(key);
          if (cell) cell.push(piece);
          else cells.set(key, [piece]);
        }
      }
    }
  }
  const streetBefore = (x: number, z: number, outX: number, outZ: number, home: string | null): Piece | null => {
    let best: Piece | null = null, nearest = REACH_M;
    for (const piece of cells.get(`${Math.floor(x / CELL_M)}/${Math.floor(z / CELL_M)}`) ?? []) {
      const dx = piece.bx - piece.ax, dz = piece.bz - piece.az;
      const share = Math.min(1, Math.max(0, ((x - piece.ax) * dx + (z - piece.az) * dz) / (dx * dx + dz * dz || 1)));
      const toX = piece.ax + dx * share - x, toZ = piece.az + dz * share - z, away = Math.hypot(toX, toZ);
      // The street that a building belongs to wins over a lane beside it.
      const felt = piece.name === home ? away * HOME_PULL : away;
      if (away >= REACH_M || felt >= nearest || toX * outX + toZ * outZ < away * AHEAD) continue;
      if ([0.1, 0.3, 0.5, 0.7, 0.9].some((part) => roofAt(x + outX * 0.4 + toX * part, z + outZ * 0.4 + toZ * part) !== null)) continue;
      nearest = felt;
      best = piece;
    }
    return best;
  };
  return city.buildings.map(({ ring, street: home }) => {
    const frontages: Frontage[] = [];
    for (let i = 0; i < ring.length; i += 2) {
      const next = (i + 2) % ring.length, dx = ring[next] - ring[i], dz = ring[next + 1] - ring[i + 1], length = Math.hypot(dx, dz);
      if (length < SHORTEST_M) continue;
      const street = streetBefore(ring[i] + dx / 2, ring[i + 1] + dz / 2, dz / length, -dx / length, home);
      if (street) frontages.push({ wall: i / 2, street: street.name, isPedestrian: street.isPedestrian });
    }
    return frontages;
  });
}
