import { expect, test } from "vitest";
import { toPlane } from "./geo";
import { BBOX } from "./liveTypes";

/** The whole transverse Mercator projection of the Israeli grid (EPSG:2039), with the usual series (Snyder 1987, p. 61). */
function israeliGrid(lon: number, lat: number): [number, number] {
  const rad = Math.PI / 180, a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), ep2 = e2 / (1 - e2), k = 1.0000067;
  const p = lat * rad, sin = Math.sin(p), cos = Math.cos(p), n = a / Math.sqrt(1 - e2 * sin * sin), t = Math.tan(p) ** 2, c = ep2 * cos * cos, A = (lon - 35.2045169444) * rad * cos;
  const m = (q: number): number => a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * q - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * q)
    + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * q) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * q));
  const east = k * n * (A + ((1 - t + c) * A ** 3) / 6 + ((5 - 18 * t + t * t + 72 * c - 58 * ep2) * A ** 5) / 120);
  const north = k * (m(p) + n * Math.tan(p) * (A ** 2 / 2 + ((5 - t + 9 * c + 4 * c * c) * A ** 4) / 24));
  return [east, north];
}

test("the short projection agrees with the full one all over the map", () => {
  const [east0, north0] = israeliGrid(35.217, 31.783);
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
    const lon = BBOX.west + ((BBOX.east - BBOX.west) * i) / 6, lat = BBOX.south + ((BBOX.north - BBOX.south) * j) / 6;
    const [east, north] = israeliGrid(lon, lat), { x, z } = toPlane(lon, lat);
    expect(Math.hypot(x - (east - east0), -z - (north - north0))).toBeLessThan(0.05);
  }
});

test("east is x and south is z", () => {
  expect(toPlane(35.217, 31.783)).toEqual({ x: 0, z: expect.closeTo(0, 9) });
  expect(toPlane(35.227, 31.783).x).toBeGreaterThan(900);
  expect(toPlane(35.217, 31.773).z).toBeGreaterThan(1100);
});
