import {
  BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, ShapeUtils, SRGBColorSpace, Vector2,
  type Object3D,
} from "three";
import { paintAreas, type Area, type AreaSet } from "../areas/areas";
import type { Building, City } from "../data/cityData";
import type { Cleaning } from "../data/demoCity";
import { clearPlaces, paintHeatGrid, type HeatGrid } from "../heat/heatGrid";
import { densify } from "../scene/streets";
import { groundAt, terrainGeometry, terrainSize } from "../scene/terrain";

/** Pale enough for the streets to show through. */
const AREA_OPACITY = 0.82, AREA_LINE_M = 5;

export const SELECTED = "#1769c2";
const HEAT_PIXELS = 1024, AREA_PIXELS = 2048;

export interface Overlays {
  /** `isFaint` keeps the shape of a landmark visible through the marking. */
  select(building: Building | null, isFaint?: boolean): void;
  /** Its borders, until something else is selected. */
  selectArea(area: Area): void;
  showHeat(grid: HeatGrid | null): void;
  /** Takes the place of the heat. Colours the ground only, never a building. */
  showAreas(set: AreaSet, steps: readonly string[], none: string): void;
  showRoute(lines: readonly Float32Array[]): void;
  showCleaning(cleaning: readonly (Cleaning | null)[] | null): void;
}

export const CLEANING_LEVELS = [
  { upTo: 24, colour: "#12917f", text: "ביממה האחרונה" },
  { upTo: 96, colour: "#e3a72f", text: "לפני 1–3 ימים" },
  { upTo: Infinity, colour: "#7d4a2b", text: "לפני 4 ימים ומעלה" },
] as const;

const flatMaterial = (colour: string, opacity = 1): MeshBasicMaterial => new MeshBasicMaterial({
  color: colour, transparent: opacity < 1, opacity, side: DoubleSide, toneMapped: false, depthWrite: opacity === 1,
  polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -24,
});

/** A glass-like shell around one building. */
function shell(building: Building): BufferGeometry {
  const { ring } = building, corners = ring.length / 2;
  const top = building.ground + building.height + 1.2, bottom = building.base - 0.5;
  const position: number[] = [], index: number[] = [];
  for (let i = 0; i < ring.length; i += 2) position.push(ring[i], bottom, ring[i + 1], ring[i], top, ring[i + 1]);
  for (let i = 0; i < corners; i++) {
    const a = i * 2, b = ((i + 1) % corners) * 2;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const contour = Array.from({ length: corners }, (_, i) => new Vector2(ring[i * 2], ring[i * 2 + 1]));
  for (const [a, b, c] of ShapeUtils.triangulateShape(contour, [])) index.push(a * 2 + 1, b * 2 + 1, c * 2 + 1);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

function strip(city: City, lines: readonly Float32Array[], width: number, lift: number): BufferGeometry {
  const position: number[] = [], index: number[] = [];
  for (const line of lines) {
    const points = densify(line, 6), count = points.length / 2, start = position.length / 3;
    for (let i = 0; i < count; i++) {
      const before = Math.max(i - 1, 0) * 2, after = Math.min(i + 1, count - 1) * 2;
      const dx = points[after] - points[before], dz = points[after + 1] - points[before + 1], length = Math.hypot(dx, dz) || 1;
      for (const side of [-0.5, 0.5]) {
        const x = points[i * 2] - (dz / length) * width * side, z = points[i * 2 + 1] + (dx / length) * width * side;
        position.push(x, groundAt(city.terrain, x, z) + lift, z);
      }
      if (i > 0) index.push(start + i * 2 - 2, start + i * 2 - 1, start + i * 2, start + i * 2, start + i * 2 - 1, start + i * 2 + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

export function createOverlays(scene: Object3D, city: City): Overlays {
  const slots = { selected: new Group(), heat: new Group(), route: new Group(), cleaning: new Group() };
  scene.add(...Object.values(slots));
  const put = (slot: Group, meshes: readonly Mesh[]): void => {
    for (const old of slot.children) {
      if (!(old instanceof Mesh)) continue;
      old.geometry.dispose();
      const material = old.material as MeshBasicMaterial;
      material.map?.dispose();
      material.dispose();
    }
    slot.clear();
    if (meshes.length > 0) slot.add(...meshes);
  };
  const above = (mesh: Mesh, order: number): Mesh => Object.assign(mesh, { renderOrder: order });

  const blank = (width: number, height: number): CanvasRenderingContext2D | null => Object.assign(document.createElement("canvas"), { width, height }).getContext("2d");
  const onGround = (grid: Parameters<typeof clearPlaces>[0], context: CanvasRenderingContext2D, opacity: number): MeshBasicMaterial => {
    // The Temple Mount and the plaza of the Western Wall take no colour from the houses beside them.
    clearPlaces(grid, context, city.terrain.minX, city.terrain.minZ, city.terrain.plates.map(({ ring }) => ring));
    const material = flatMaterial("#ffffff", opacity);
    material.map = new CanvasTexture(context.canvas);
    material.map.colorSpace = SRGBColorSpace;
    return material;
  };

  return {
    selectArea: ({ rings }) => {
      const lines = rings.map((ring) => Float32Array.from([...ring, ring[0], ring[1]]));
      put(slots.selected, [
        above(new Mesh(strip(city, lines, 9, 0.9), flatMaterial(SELECTED)), 11),
        // A faint copy shines through the buildings, so the whole border stays visible from above.
        above(new Mesh(strip(city, lines, 9, 0.9), Object.assign(flatMaterial(SELECTED, 0.4), { depthTest: false })), 12),
      ]);
    },
    select: (building, isFaint = false) => put(slots.selected, building ? [above(new Mesh(shell(building), flatMaterial(SELECTED, isFaint ? 0.26 : 0.62)), 20)] : []),
    showHeat: (grid) => {
      if (!grid) return put(slots.heat, []);
      const context = blank(HEAT_PIXELS, HEAT_PIXELS);
      if (!context) return;
      paintHeatGrid(grid, context);
      const material = onGround(grid, context, 0.95);
      // The grid is made of whole cells and reaches a little past the ground, so only part of the picture is used.
      const { width, depth } = terrainSize(city.terrain);
      material.map?.repeat.set(width / (grid.cols * grid.cellM), depth / (grid.rows * grid.cellM));
      if (material.map) material.map.offset.y = 1 - material.map.repeat.y;
      put(slots.heat, [above(new Mesh(terrainGeometry(city.terrain, 0.4), material), 8)]);
    },
    showAreas: (set, steps, none) => {
      const { minX, minZ } = city.terrain, { width, depth } = terrainSize(city.terrain), perM = AREA_PIXELS / Math.max(width, depth);
      const context = blank(Math.round(width * perM), Math.round(depth * perM));
      if (!context) return;
      paintAreas(set, context, (x, z) => [(x - minX) * perM, (z - minZ) * perM], { steps, none, line: "#ffffff", lineWidth: AREA_LINE_M * perM });
      put(slots.heat, [above(new Mesh(terrainGeometry(city.terrain, 0.4), onGround({ cols: width, rows: depth, cellM: 1 }, context, AREA_OPACITY)), 8)]);
    },
    showRoute: (lines) => put(slots.route, lines.length === 0 ? [] : [
      above(new Mesh(strip(city, lines, 9, 0.7), flatMaterial("#ffffff")), 10),
      above(new Mesh(strip(city, lines, 6, 0.9), flatMaterial(SELECTED)), 11),
      // A faint copy shines through the buildings, so the whole drive stays visible from above.
      above(new Mesh(strip(city, lines, 6, 0.9), Object.assign(flatMaterial(SELECTED, 0.45), { depthTest: false })), 12),
    ]),
    showCleaning: (cleaning) => put(slots.cleaning, !cleaning ? [] : CLEANING_LEVELS.map((level, at) => {
      const from = at === 0 ? 0 : CLEANING_LEVELS[at - 1].upTo;
      const lines = city.lines.filter((_, i) => {
        const entry = cleaning[i];
        return entry && entry.hoursAgo >= from && entry.hoursAgo < level.upTo;
      });
      return above(new Mesh(strip(city, lines.map((line) => line.line), 6, 0.45), flatMaterial(level.colour)), 9);
    })),
  };
}
