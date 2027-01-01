import { Color, SRGBColorSpace } from "three";
import type { City } from "../data/cityData";
import type { DemoCity } from "../data/demoCity";
import { buildHeatGrid, heatColour, type HeatGrid, type HeatPoint } from "../heat/heatGrid";
import type { Rgb } from "../scene/buildings";
import { terrainSize } from "../scene/terrain";
import type { FoundItem, HeatKind } from "../ui/panels";

export const HEAT_CELL_M = 120;
/** A rate needs more people behind it than a count, or a few calls look like a crisis. */
export const hideBelow = (kind: HeatKind): number => (kind === "hotline" ? 50 : 10);

const toLinear = (red: number, green: number, blue: number): Rgb => {
  const colour = new Color().setRGB(red / 255, green / 255, blue / 255, SRGBColorSpace);
  return [colour.r, colour.g, colour.b];
};
export const FLAGGED: Rgb = toLinear(255, 74, 56);
export const QUIET: Rgb = toLinear(226, 222, 214);
/** Buildings that a notice rests on: where the calls came from, or the kindergarten. Red stays for a building with a contradiction. */
export const NOTICED: Rgb = toLinear(92, 160, 238);
const HIDDEN: Rgb = toLinear(170, 170, 170);

const CONFIDENCE_ORDER = { high: 0, medium: 1, low: 2 } as const;

export function listFindings(city: City, demo: DemoCity): FoundItem[] {
  return demo.records
    .flatMap((record, index) => record.findings.map((finding): FoundItem => ({ index, building: city.buildings[index], finding })))
    .sort((a, b) => CONFIDENCE_ORDER[a.finding.confidence] - CONFIDENCE_ORDER[b.finding.confidence]);
}

/** null = missing. A building with missing data stays out of the sums instead of counting as zero. */
const WEIGHTS: Record<HeatKind, (demo: DemoCity, index: number) => number | null> = {
  residents: (demo, index) => demo.records[index].residents?.value ?? null,
  under6: (demo, index) => demo.records[index].under6,
  over65: (demo, index) => demo.records[index].over65,
  // Calls count only where the residents are known, or the rate per resident would come out too high.
  hotline: (demo, index) => (demo.records[index].residents ? demo.records[index].hotlineCalls : null),
};

export interface HeatLayer {
  grid: HeatGrid;
  colourOf: (index: number) => Rgb;
  /** Buildings left out because their number is missing. */
  missing: number;
}

/** `isCounted`: leaves out outlines that are only a part of a landmark. Builds the grid and a colour for each building, so that the pattern shows on roofs and not only between them. */
export function heatLayer(city: City, demo: DemoCity, kind: HeatKind, isCounted: (index: number) => boolean = () => true): HeatLayer {
  const { terrain } = city, { width, depth } = terrainSize(terrain);
  const bounds = { minX: terrain.minX, minZ: terrain.minZ, maxX: terrain.minX + width, maxZ: terrain.minZ + depth };
  const cellOf = (index: number, { cols, rows }: Pick<HeatGrid, "cols" | "rows">): number => {
    const { x, z } = city.buildings[index].centre;
    const col = Math.min(Math.max(Math.floor((x - bounds.minX) / HEAT_CELL_M), 0), cols - 1);
    const row = Math.min(Math.max(Math.floor((z - bounds.minZ) / HEAT_CELL_M), 0), rows - 1);
    return row * cols + col;
  };
  const pointsOf = (which: HeatKind): HeatPoint[] => city.buildings.flatMap(({ centre }, index) => {
    const weight = WEIGHTS[which](demo, index);
    return weight === null || !isCounted(index) ? [] : [{ ...centre, weight }];
  });
  const full = buildHeatGrid(pointsOf(kind), bounds, {
    cellM: HEAT_CELL_M, hideBelow: hideBelow(kind), ...(kind === "hotline" ? { per1000: pointsOf("residents") } : {}),
  });
  const missing = city.buildings.flatMap((_, index) => (isCounted(index) && WEIGHTS[kind](demo, index) === null ? [cellOf(index, full)] : []));
  const incomplete = new Set(missing);
  // Nothing counted and something missing means "not known", not zero.
  const cells = full.cells.map((cell, at) => (cell.value === 0 && incomplete.has(at) ? { ...cell, value: null } : cell));
  // One tower block would push every other cell to the pale end, so the darkest colour starts at the busiest 3%.
  const busy = cells.map((cell) => cell.value ?? 0).filter((value) => value > 0).sort((a, b) => a - b);
  const grid = { ...full, cells, max: busy[Math.floor(busy.length * 0.97)] ?? 0 };
  const colours = grid.cells.map(({ value }): Rgb => {
    if (value === null) return HIDDEN;
    if (value === 0 || grid.max === 0) return QUIET;
    return toLinear(...heatColour(value / grid.max));
  });
  return { grid, missing: missing.length, colourOf: (index) => (isCounted(index) ? colours[cellOf(index, grid)] : QUIET) };
}
