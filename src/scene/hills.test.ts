import { describe, expect, it } from "vitest";
import base from "../../public/data/base.json";
import file from "../../public/data/hills.json";
import oldBase from "../../public/data/old-city/base.json";
import { AREAS, distanceTo } from "../data/areas";
import { hillsGeometry, type HillsFile } from "./hills";

const hills: HillsFile = file;
/** The height of the drawn hills: between the corners of a cell, in the same two triangles. */
function heightAt(x: number, z: number): number {
  const { minX, minZ, step, cols, heights } = hills, a = (x - minX) / step, b = (z - minZ) / step, col = Math.min(Math.floor(a), cols - 2), row = Math.floor(b), u = a - col, v = b - row, at = (c: number, r: number): number => heights[r * cols + c];
  return u + v <= 1 ? at(col, row) + u * (at(col + 1, row) - at(col, row)) + v * (at(col, row + 1) - at(col, row)) : at(col + 1, row + 1) + (1 - u) * (at(col, row + 1) - at(col + 1, row + 1)) + (1 - v) * (at(col + 1, row) - at(col + 1, row + 1));
}

describe("the hills around the map", () => {
  it("stay under the ground of the map everywhere", () => {
    for (const [ground] of [base, oldBase]) ground.heights.forEach((height, i) => {
      const x = ground.minX + (i % ground.cols) * ground.step, z = ground.minZ + Math.floor(i / ground.cols) * ground.step;
      if (heightAt(x, z) > height / 10) throw new Error(`${x}, ${z}: ${heightAt(x, z)} over ${height / 10}`);
    });
  });

  it("meet the map without a deep step at its edge, and reach far on every side", () => {
    const gaps = base[0].heights.flatMap((height, i) => {
      const col = i % base[0].cols, row = Math.floor(i / base[0].cols);
      return col === 0 || row === 0 || row === base[0].rows - 1 ? [height / 10 - heightAt(base[0].minX + col * base[0].step, base[0].minZ + row * base[0].step)] : [];
    });
    expect(gaps.reduce((a, b) => a + b, 0) / gaps.length).toBeLessThan(30);
    for (const { ground } of AREAS) expect(distanceTo({ minX: hills.minX, minZ: hills.minZ, maxX: -hills.minX, maxZ: -hills.minZ }, ground.minX, ground.maxZ)).toBe(0);
  });

  it("know the land: the Mount of Olives and Nebi Samuel are high, the desert in the east lies deep", () => {
    expect(heightAt(2800, 200)).toBeGreaterThan(740);
    expect(heightAt(-4000, -5600)).toBeGreaterThan(800);
    expect(heightAt(8800, 1000)).toBeLessThan(450);
  });

  it("face upwards", () => {
    const geometry = hillsGeometry(hills), normal = geometry.getAttribute("normal");
    for (let i = 0; i < normal.count; i++) expect(normal.getY(i)).toBeGreaterThan(0.3);
    expect(() => hillsGeometry({ ...hills, cols: 90 })).toThrow();
  });
});
