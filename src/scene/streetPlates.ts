import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from "three";
import type { City } from "../data/cityData";
import { STOREY_M } from "./facadePaint";
import type { GroundFloor } from "./groundFloor";
import { PLATE_COLUMNS as COLUMNS, streetNames } from "./shopPaint";
import type { Surroundings } from "./surroundings";
import { groundAt } from "./terrain";

const WIDE_M = 0.95, TALL_M = 0.33, ABOVE_GROUND_M = 3.05, OUT_M = 0.05, FROM_CORNER_M = 0.75;
/** One plate for each street within this distance. */
const APART_M = 45;
/** A wall ends at a corner of the street when another street passes this close. */
const CORNER_M = 17;
const HEBREW = /[\u05d0-\u05ea]/;

/** Name plates on the corners of houses, so that a walker knows where they are. The names are mapped; the plates and their places are for looks. */
export function createStreetPlates(city: City, { frontages, stretches }: GroundFloor, surroundings: Surroundings, quality: "high" | "low"): Mesh {
  const hung = new Map<string, { x: number; z: number }[]>(), plates: { x: number; z: number; dx: number; dz: number; street: string }[] = [];
  const corners = new Map<string, { x: number; z: number; name: string }[]>();
  const key = (x: number, z: number): string => `${Math.floor(x / 30)}/${Math.floor(z / 30)}`;
  for (const { name, line } of city.lines) {
    if (!name) continue;
    for (let i = 0; i + 1 < line.length; i += 2) {
      const cell = corners.get(key(line[i], line[i + 1])) ?? [];
      cell.push({ x: line[i], z: line[i + 1], name });
      corners.set(key(line[i], line[i + 1]), cell);
    }
  }
  const meetsAnother = (x: number, z: number, name: string): boolean => [-30, 0, 30].some((dx) => [-30, 0, 30].some((dz) =>
    (corners.get(key(x + dx, z + dz)) ?? []).some((point) => point.name !== name && Math.hypot(point.x - x, point.z - z) < CORNER_M)));
  city.buildings.forEach(({ ring, height, areaM2 }, building) => {
    if (height < STOREY_M * 1.3 || areaM2 < 60) return;
    for (const { wall, street } of frontages[building]) {
      const i = wall * 2, next = (i + 2) % ring.length, dx = ring[next] - ring[i], dz = ring[next + 1] - ring[i + 1], length = Math.hypot(dx, dz);
      if (length < 5 || !HEBREW.test(street)) continue;
      for (const along of [FROM_CORNER_M, length - FROM_CORNER_M]) {
        // The sign of a shop leaves no room for a plate.
        if (stretches[building].get(wall)?.some(({ from, to, unit }) => unit !== null && along >= from && along <= to)) continue;
        const x = ring[i] + (dx * along) / length, z = ring[i + 1] + (dz * along) / length, others = hung.get(street) ?? [];
        if (others.some((other) => Math.hypot(other.x - x, other.z - z) < APART_M) || !meetsAnother(x, z, street)) continue;
        hung.set(street, [...others, { x, z }]);
        plates.push({ x, z, dx: dx / length, dz: dz / length, street });
      }
    }
  });
  // Only names that hang somewhere are painted, which keeps the picture small enough for a phone.
  const names = [...hung.keys()], rowOf = new Map(names.map((name, i) => [name, i])), rows = Math.ceil(names.length / COLUMNS);
  const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [];
  for (const { x, z, dx, dz, street } of plates) {
    const number = rowOf.get(street) ?? 0, y = groundAt(city.terrain, x + dz, z - dx) + ABOVE_GROUND_M, start = position.length / 3;
    const left = (number % COLUMNS) / COLUMNS, low = 1 - (Math.floor(number / COLUMNS) + 1) / rows;
    // Seen from the street the wall runs from right to left.
    for (const [side, up] of [[1, 0], [-1, 0], [-1, 1], [1, 1]]) {
      position.push(x + dz * OUT_M + dx * side * WIDE_M * 0.5, y + up * TALL_M, z - dx * OUT_M + dz * side * WIDE_M * 0.5);
      normal.push(dz, 0, -dx);
      uv.push(left + (side < 0 ? 1 : 0) / COLUMNS, low + up / rows);
    }
    index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const material = new MeshStandardMaterial({ map: streetNames(names, quality), roughness: 0.5 });
  surroundings.apply(material);
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}
