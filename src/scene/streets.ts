import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, type CanvasTexture } from "three";
import type { City, Terrain } from "../data/cityData";
import type { SurfaceBlock, SurfaceKind } from "../data/streetData";
import { blockOf, createMarkings } from "./markings";
import { KERB_PAINTS, paintAsphalt, paintKerbs, paintPavers, paintSlabs, repeating } from "./paintKit";
import type { Surroundings } from "./surroundings";
import { groundAt } from "./terrain";

/** Heights above the ground. The pavement stands one kerb above the road. */
export const ROAD_LIFT_M = 0.06;
export const PAVEMENT_LIFT_M = 0.2;
const KERB_WIDTH_M = 0.26;
const KERB_LENGTH_M = 2;
const STEP_M = 5;

/** Splits a line into short steps so that it follows the hills. */
export function densify(line: Float32Array, step = STEP_M): Float32Array {
  const points: number[] = [];
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, az, bx, bz] = line.subarray(i, i + 4);
    const pieces = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let part = 0; part < pieces; part++) {
      points.push(ax + ((bx - ax) * part) / pieces, az + ((bz - az) * part) / pieces);
    }
  }
  points.push(line[line.length - 2], line[line.length - 1]);
  return Float32Array.from(points);
}

/** Slow, wide changes of tone that hide the repeat of the texture. */
const drift = (x: number, z: number): number =>
  0.93 + 0.05 * Math.sin(x * 0.021 + Math.sin(z * 0.013) * 2) + 0.05 * Math.sin(z * 0.034 + Math.sin(x * 0.027) * 1.7);

function surfaceGeometry({ xz, index }: SurfaceBlock, terrain: Terrain, lift: number, tileM: number): BufferGeometry {
  const count = xz.length / 2;
  const position = new Float32Array(count * 3), uv = new Float32Array(count * 2), colour = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = xz[i * 2], z = xz[i * 2 + 1];
    position.set([x, groundAt(terrain, x, z) + lift, z], i * 3);
    uv.set([x / tileM, z / tileM], i * 2);
    colour.fill(drift(x, z), i * 3, i * 3 + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
  geometry.setAttribute("color", new BufferAttribute(colour, 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeVertexNormals();
  return geometry;
}

function kerbGeometry(city: City, kerbs: City["street"]["kerbs"]): BufferGeometry {
  const position: number[] = [], uv: number[] = [], index: number[] = [];
  for (const { paint, line } of kerbs) {
    const points = densify(line, 11), count = points.length / 2, row = 1 - (paint + 0.5) / KERB_PAINTS.length;
    let run = 0;
    for (let i = 0; i < count; i++) {
      const before = Math.max(i - 1, 0) * 2, after = Math.min(i + 1, count - 1) * 2;
      const dx = points[after] - points[before], dz = points[after + 1] - points[before + 1], length = Math.hypot(dx, dz) || 1;
      const x = points[i * 2], z = points[i * 2 + 1], ground = groundAt(city.terrain, x, z);
      if (i > 0) run += Math.hypot(x - points[i * 2 - 2], z - points[i * 2 - 1]);
      const sideX = (-dz / length) * KERB_WIDTH_M * 0.5, sideZ = (dx / length) * KERB_WIDTH_M * 0.5;
      for (const [side, height, across] of [[-1, 0, -0.07], [-1, PAVEMENT_LIFT_M + 0.012, -0.02], [1, PAVEMENT_LIFT_M + 0.012, 0.02], [1, 0, 0.07]]) {
        position.push(x + sideX * side, ground + height, z + sideZ * side);
        uv.push(run / KERB_LENGTH_M, row + across);
      }
      if (i === 0) continue;
      const at = position.length / 3 - 8;
      for (const lane of [0, 1, 2]) index.push(at + lane, at + lane + 1, at + lane + 4, at + lane + 4, at + lane + 1, at + lane + 5);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  // Flat faces make the kerb read as a stone edge and not as a rounded bump.
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

export function createStreets(city: City, surroundings: Surroundings, quality: "high" | "low"): Group {
  const size = quality === "high" ? 1024 : 512;
  const group = new Group();
  const material = (map: CanvasTexture, colour: string, order: number, roughness = 0.94, vertexColors = true): MeshStandardMaterial => {
    const result = new MeshStandardMaterial({
      map, color: colour, roughness, vertexColors, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 4,
    });
    surroundings.apply(result);
    return result;
  };
  const pavers = repeating("pavers", size, paintPavers);
  const surfaces: Record<SurfaceKind, { material: MeshStandardMaterial; lift: number; tileM: number }> = {
    asphalt: { material: material(repeating("asphalt", size, paintAsphalt), "#c6c3be", 2, 0.86), lift: ROAD_LIFT_M, tileM: 14 },
    sidewalk: { material: material(pavers, "#cfc8bb", 1), lift: PAVEMENT_LIFT_M, tileM: 3 },
    stone: { material: material(repeating("slabs", size, paintSlabs), "#e3d9c6", 1, 0.8), lift: PAVEMENT_LIFT_M, tileM: 6 },
    path: { material: material(pavers, "#d8c9ac", 1), lift: 0.1, tileM: 3 },
  };
  for (const kind of Object.keys(surfaces) as SurfaceKind[]) {
    for (const block of city.street.surfaces[kind]) {
      const mesh = new Mesh(surfaceGeometry(block, city.terrain, surfaces[kind].lift, surfaces[kind].tileM), surfaces[kind].material);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  // Kerbs are cut into blocks of the city, so that those out of view cost nothing.
  const kerbStone = material(repeating("kerbs", 256, paintKerbs), "#ffffff", 0, 0.9, false), blocks = new Map<string, City["street"]["kerbs"][number][]>();
  for (const kerb of city.street.kerbs) {
    const key = blockOf(kerb.line[0], kerb.line[1]);
    blocks.set(key, [...(blocks.get(key) ?? []), kerb]);
  }
  for (const kerbs of blocks.values()) {
    const kerb = new Mesh(kerbGeometry(city, kerbs), kerbStone);
    kerb.receiveShadow = true;
    group.add(kerb);
  }
  group.add(...createMarkings(city, surroundings));
  return group;
}

const TRACK_WIDTH_M = 2.9;
const RAIL_GAUGE_M = 1.435;

/** Rails set in a paved bed, level with the street around them. */
export function createTracks(city: City, surroundings: Surroundings): Group {
  const strips = [[0, TRACK_WIDTH_M, 0.215, "#b9b2a6", 0.9], [-RAIL_GAUGE_M / 2, 0.09, 0.225, "#6c6f73", 0.35], [RAIL_GAUGE_M / 2, 0.09, 0.225, "#6c6f73", 0.35]] as const;
  const group = new Group();
  for (const [offset, width, lift, colour, roughness] of strips) {
    const position: number[] = [], index: number[] = [], uv: number[] = [];
    for (const line of city.street.rails) {
      const points = densify(line), count = points.length / 2;
      for (let i = 0; i < count; i++) {
        const before = Math.max(i - 1, 0) * 2, after = Math.min(i + 1, count - 1) * 2;
        const dx = points[after] - points[before], dz = points[after + 1] - points[before + 1], length = Math.hypot(dx, dz) || 1;
        for (const side of [-1, 1]) {
          const reach = offset + (side * width) / 2, x = points[i * 2] - (dz / length) * reach, z = points[i * 2 + 1] + (dx / length) * reach;
          position.push(x, groundAt(city.terrain, x, z) + lift, z);
          uv.push(x / 4, z / 4);
        }
        const at = position.length / 3;
        if (i > 0) index.push(at - 4, at - 3, at - 2, at - 2, at - 3, at - 1);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const order = offset === 0 ? 3 : 5;
    const material = new MeshStandardMaterial({
      map: offset === 0 ? repeating("track bed", 512, paintSlabs) : null, color: colour, roughness, metalness: offset === 0 ? 0 : 0.7, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 4,
    });
    surroundings.apply(material);
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
