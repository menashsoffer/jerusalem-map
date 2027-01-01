import { expect, it } from "vitest";
import type { Building } from "./cityData";
import { createRoofFinder } from "./roofs";

const house = { ring: Float32Array.from([40, 10, 60, 10, 60, 30, 40, 30]), holes: [Float32Array.from([48, 18, 52, 18, 52, 22, 48, 22])], ground: 800, height: 12 } as unknown as Building;
const roofAt = createRoofFinder([house]);

it("finds the roof on both sides of a cell border", () => {
  expect(roofAt(45, 20)).toBe(812);
  expect(roofAt(55, 20)).toBe(812);
});

it("sees the sky in a courtyard", () => {
  expect(roofAt(51, 20)).toBeNull();
});

it("sees open sky beside the house, unless the margin reaches it", () => {
  expect(roofAt(63, 20)).toBeNull();
  expect(roofAt(63, 20, 4)).toBe(812);
});

it("sees a tower that stands inside the wider outline of its lower floors, whichever comes first", () => {
  const tower = { ...house, ring: Float32Array.from([42, 12, 46, 12, 46, 16, 42, 16]), holes: [], height: 68 } as unknown as Building;
  for (const both of [[house, tower], [tower, house]]) {
    const highest = createRoofFinder(both);
    expect(highest(44, 14)).toBe(868);
    expect(highest(57, 25)).toBe(812);
  }
});
