import { BBOX } from "./liveTypes";

const RAD = Math.PI / 180;
/** The point that is 0, 0 on the map, the same as in tools/build_scene.py. */
const ORIGIN = { lon: 35.217, lat: 31.783 };
/** GRS80, the ellipsoid of the Israeli grid, and the scale of the grid on its middle line. */
const AXIS = 6378137, FLAT = 0.00669438002290, SCALE = 1.0000067, MIDDLE_LON = 35.2045169444;

/** Metres of the map from degrees. The full projection is not needed over 2 km: the error stays below 5 cm, see geo.test.ts. */
export function toPlane(lon: number, lat: number): { x: number; z: number } {
  const at = (l: number, p: number): [number, number] => {
    const sin = Math.sin(p * RAD), cos = Math.cos(p * RAD), across = AXIS / Math.sqrt(1 - FLAT * sin * sin), away = (l - MIDDLE_LON) * RAD;
    return [across * cos * away, (across * sin * cos * away * away) / 2];
  };
  const middle = ((lat + ORIGIN.lat) / 2) * RAD, along = (AXIS * (1 - FLAT)) / (1 - FLAT * Math.sin(middle) ** 2) ** 1.5;
  const [east, bend] = at(lon, lat), [east0, bend0] = at(ORIGIN.lon, ORIGIN.lat);
  return { x: (east - east0) * SCALE, z: -(along * (lat - ORIGIN.lat) * RAD + bend - bend0) * SCALE };
}

export const isInCity = (lon: number, lat: number): boolean => lon >= BBOX.west && lon <= BBOX.east && lat >= BBOX.south && lat <= BBOX.north;
