import { describe, expect, it, vi } from "vitest";
import { buildHeatGrid, clearPlaces, paintHeatGrid } from "./heatGrid";

const bounds = { minX: 0, minZ: 0, maxX: 200, maxZ: 100 };
const at = (x: number, z: number, weight: number) => ({ x, z, weight });

describe("buildHeatGrid", () => {
  it("shows an empty cell as zero and hides a small group", () => {
    const grid = buildHeatGrid([at(50, 50, 4)], bounds, { cellM: 100, hideBelow: 10 });
    expect(grid.cells.map((cell) => cell.value)).toEqual([null, 0]);
    expect(grid.max).toBe(0);
  });

  it("counts a point on the edge once", () => {
    const grid = buildHeatGrid([at(200, 100, 12), at(100, 0, 20)], bounds, { cellM: 100, hideBelow: 10 });
    expect(grid.cells.map((cell) => cell.value)).toEqual([0, 32]);
  });

  it("gives a rate per 1,000 people and hides cells without people", () => {
    const grid = buildHeatGrid([at(50, 50, 5), at(150, 50, 5)], bounds, { cellM: 100, hideBelow: 0, per1000: [at(50, 50, 500)] });
    expect(grid.cells.map((cell) => cell.value)).toEqual([10, null]);
  });

  it("leaves out points outside the area and numbers that make no sense", () => {
    const grid = buildHeatGrid([at(201, 50, 20), at(-1, 50, 20), at(50, 50, Number.NaN), at(50, 50, -30)], bounds, { cellM: 100, hideBelow: 0 });
    expect(grid.cells.map((cell) => cell.value)).toEqual([0, 0]);
    expect(() => buildHeatGrid([], bounds, { cellM: 0, hideBelow: 0 })).toThrow(RangeError);
  });
});

describe("paintHeatGrid", () => {
  it("fills cells with a value, hatches hidden ones and leaves zero clear", () => {
    const calls = { fillRect: vi.fn(), stroke: vi.fn(), clearRect: vi.fn() };
    const quiet = Object.fromEntries(["save", "restore", "beginPath", "rect", "clip", "moveTo", "lineTo"].map((name) => [name, vi.fn()]));
    const context = { canvas: { width: 300, height: 100 }, createRadialGradient: () => ({ addColorStop: vi.fn() }), ...quiet, ...calls } as unknown as CanvasRenderingContext2D;
    const area = { minX: 0, minZ: 0, maxX: 300, maxZ: 100 };
    paintHeatGrid(buildHeatGrid([at(50, 50, 3), at(150, 50, 30)], area, { cellM: 100, hideBelow: 10 }), context);
    expect([calls.clearRect, calls.fillRect, calls.stroke].map((call) => call.mock.calls.length)).toEqual([1, 1, 1]);
  });
});

describe("clearPlaces", () => {
  it("rubs out exactly the outline of a place", () => {
    const grid = buildHeatGrid([at(50, 50, 40)], bounds, { cellM: 100, hideBelow: 0 }), corners: number[][] = [], modes: string[] = [];
    const context = { canvas: { width: 400, height: 200 }, save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), closePath: vi.fn(), lineTo: (x: number, y: number) => corners.push([x, y]), fill() { modes.push(this.globalCompositeOperation); }, globalCompositeOperation: "", fillStyle: "" };
    clearPlaces(grid, context as unknown as CanvasRenderingContext2D, 0, 0, [[10, 20, 60, 20, 60, 90]]);
    expect(corners).toEqual([[20, 40], [120, 40], [120, 180]]);
    expect(modes).toEqual(["destination-out"]);
  });
});
