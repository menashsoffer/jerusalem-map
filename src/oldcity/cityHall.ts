import type { Opening, Rgb, Shape, Skin, Spot } from "./shapeList";

// The main Jerusalem City Hall on Safra Square. Personal map of Menash, not a municipal site: no emblem and no lettering.
// Axes: the plan is turned. "Along" runs along the facade, roughly east. "Out" runs roughly south.
// The plaza front is at out 32.7 to 34, the north side at out 0. Zero is the plaza level.
// In the east the ground is about 4 m lower, so the walls start at -5 m.
//
// Sources, read on 2026-12-31:
//   Six storeys, architects Jack Diamond and Kolker, Kolker, Epstein, opened 1993: English Wikipedia, "Safra Square".
//   Outline from OpenStreetMap, as given in the task check.
// Heights from photographs, as given in the task: wall 17.5 m, the two towers 22.5 m, the metal canopy 19.5 m. No written height was found.
// The north drum around (50, 9) with radius about 8 m is an estimate from an aerial photograph.
// Looked at, not copied: "117876 safra square jerusalem city hall jerusalem PikiWiki Israel.jpg" (Baruch Niv, CC BY 2.5),
// "Jerusalem, Kikar Safra, City hall 01.jpg" (Daniel Baránek, CC BY-SA 3.0),
// "City Hall Jerusalem IMG 9805.jpg" (CC BY-SA 4.0),
// "WikiAir IL-13-06 024 - Jerusalem.JPG" (Neukoln, CC BY-SA 3.0), on Wikimedia Commons.

/** Metres from the plaza to the top of the building. */
export const CITY_HALL_TOP_M = 22.5;

const CREAM: Rgb = [0.9, 0.86, 0.76];
const PINK: Rgb = [0.86, 0.74, 0.66];
const TRIM: Rgb = [0.92, 0.88, 0.8];
const GLASS: Rgb = [0.55, 0.68, 0.78];
const METAL: Rgb = [0.42, 0.5, 0.58];
const DOME: Rgb = [0.38, 0.44, 0.5];

const OUTLINE: readonly Spot[] = [
  [72.3, 0], [72.3, 33.9], [54.4, 34], [54.4, 35.7], [49.5, 35.6], [49.5, 32.4], [47.8, 32.5], [45.2, 33.8],
  [43.4, 33.7], [40.1, 32.2], [37.3, 32.2], [37.3, 34.7], [33.6, 34.8], [33.6, 32.7], [-3.2, 32.7], [-3.3, 3.7], [0, 3.6], [0, 0],
];
const BOTTOM = -5, BAND = 6.2, WALL = 17.5, GLASS_TOP = 17.5, CANOPY = 19.5, TOWER = 22.5;
const DRUM: Spot = [50, 9], DRUM_R = 8;

const centroid = (ring: readonly Spot[]): Spot => {
  const sum = ring.reduce(([a, o], [along, out]) => [a + along, o + out], [0, 0] as [number, number]);
  return [sum[0] / ring.length, sum[1] / ring.length];
};

const outward = (from: Spot, to: Spot): Spot => {
  const mid: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const da = to[0] - from[0], dout = to[1] - from[1], size = Math.hypot(da, dout) || 1;
  const left: Spot = [mid[0] - dout / size, mid[1] + da / size];
  const [cx, cy] = centroid(OUTLINE);
  return Math.hypot(left[0] - cx, left[1] - cy) > Math.hypot(mid[0] - cx, mid[1] - cy) ? left : [mid[0] + dout / size, mid[1] - da / size];
};

const wall = (skin: Skin, tint: Rgb, from: Spot, to: Spot, bottom: number, top: number, openings: readonly Opening[] = []): Shape =>
  ({ kind: "wall", skin, tint, from, to, outer: outward(from, to), bottom, top, openings });

const lengthOf = (from: Spot, to: Spot): number => Math.hypot(to[0] - from[0], to[1] - from[1]);

const bayOpenings = (length: number, bays: number): Opening[] => {
  const openings: Opening[] = [];
  for (let i = 0; i < bays; i++) {
    const mid = ((i + 0.5) * length) / bays;
    openings.push({ at: mid, sill: 0.08, wide: Math.min(5, length / bays - 1.2), tall: 6, head: "flat", fill: "dark", deep: 0.28 });
    for (const shift of [-1.35, 1.35]) {
      openings.push({ at: mid + shift, sill: 6.55, wide: 2.2, tall: 8.2, head: "flat", fill: "window", deep: 0.22, hasSill: true });
    }
  }
  return openings;
};

const pairWindows = (length: number, count: number, sill: number): Opening[] =>
  Array.from({ length: count }, (_, i) => {
    const mid = ((i + 0.5) * length) / count;
    return [-1.3, 1.3].map((shift) => ({ at: mid + shift, sill, wide: 2.2, tall: Math.min(8.2, WALL - sill - 0.3), head: "flat" as const, fill: "window" as const, deep: 0.22, hasSill: true }));
  }).flat();

const towerOpenings = (length: number): Opening[] =>
  [8.2, 11.4, 14.6].map((sill) => ({ at: length / 2, sill, wide: Math.min(1.3, length - 0.4), tall: 2.2, head: "flat" as const, fill: "window" as const, deep: 0.2 }));

const openingsFor = (from: Spot, to: Spot, high: boolean): Opening[] => {
  const length = lengthOf(from, to), midAlong = (from[0] + to[0]) / 2, midOut = (from[1] + to[1]) / 2;
  if (midOut > 32 && length > 30) return bayOpenings(length, 5);
  if (midOut > 32 && length > 14 && midAlong > 54) return bayOpenings(length, 2);
  if (midOut > 32 && midAlong > 37 && midAlong < 50 && length > 2.2) {
    const wide = Math.min(length > 6 ? 6.2 : length - 0.5, length - 0.4);
    return [
      { at: length / 2, sill: 0.08, wide, tall: 5.9, head: "flat", fill: "dark", deep: 0.4 },
      { at: length / 2, sill: 9.1, wide, tall: 2.3, head: "flat", fill: "window", deep: 0.7, hasSill: true },
      { at: length / 2, sill: 12.1, wide, tall: 2.3, head: "flat", fill: "window", deep: 0.7, hasSill: true },
    ];
  }
  if (midOut > 33.5 && length < 6) return towerOpenings(length);
  if (midOut < 1.2 && length > 20) return pairWindows(length, high ? 9 : 8, 6.55);
  if ((midAlong < 1 || midAlong > 70) && length > 12) return pairWindows(length, high ? 4 : 3, 6.55);
  if (length > 2.4) return [{ at: length / 2, sill: 8.4, wide: Math.min(1.2, length - 0.5), tall: 2.4, head: "flat", fill: "window", deep: 0.2 }];
  return [];
};

const canopy = (high: boolean): Shape[] => {
  const bars: Shape[] = [
    { kind: "box", skin: "metal", tint: METAL, along: [-2.8, 72], out: [32.4, 36.4], bottom: CANOPY - 0.18, top: CANOPY },
    { kind: "face", skin: "metal", tint: METAL, corners: [[-2.8, CANOPY, 32.4], [72, CANOPY, 32.4], [72, CANOPY, 36.4], [-2.8, CANOPY, 36.4]], facing: [0, 1, 0] },
  ];
  if (!high) return bars;
  for (let along = -2; along < 71; along += 3.4) {
    bars.push({ kind: "box", skin: "metal", tint: METAL, along: [along, along + 0.12], out: [32.5, 36.3], bottom: CANOPY - 0.55, top: CANOPY - 0.18 });
  }
  return bars;
};

const drum = (high: boolean): Shape[] => [
  { kind: "turned", skin: "ashlar", tint: CREAM, middle: DRUM, sides: high ? 20 : 12, profile: [[DRUM_R, BOTTOM], [DRUM_R, 17.2], [DRUM_R - 0.3, 17.6]] },
  { kind: "turned", skin: "metal", tint: DOME, middle: DRUM, sides: high ? 20 : 12, profile: [[DRUM_R - 0.4, 17.6], [DRUM_R - 1.6, 19.4], [4.2, 20.8], [0.2, CITY_HALL_TOP_M]] },
];

export const buildCityHall = (detail: "low" | "high"): Shape[] => {
  const high = detail === "high", shapes: Shape[] = [];
  OUTLINE.forEach((from, i) => {
    const to = OUTLINE[(i + 1) % OUTLINE.length], openings = openingsFor(from, to, high);
    const tower = Math.min(from[1], to[1]) > 33.4 && lengthOf(from, to) < 8;
    const stoneTop = tower ? TOWER : 15.15;
    shapes.push(wall("ashlar", PINK, from, to, BOTTOM, BAND, openings.filter((opening) => opening.sill < BAND && opening.sill + opening.tall <= BAND - 0.02)));
    shapes.push(wall("ashlar", CREAM, from, to, BAND, stoneTop, openings.filter((opening) => opening.sill >= BAND && opening.sill + opening.tall <= stoneTop - 0.02)));
    if (tower) shapes.push(wall("ashlar", CREAM, from, to, 15.15, TOWER, openings.filter((opening) => opening.sill >= 15.15)));
    else shapes.push(wall("glass", GLASS, from, to, 15.15, GLASS_TOP));
  });
  shapes.push(
    { kind: "face", skin: "trim", tint: TRIM, corners: [[-3.2, WALL, 0], [72.3, WALL, 0], [72.3, WALL, 32.7], [-3.2, WALL, 32.7]], facing: [0, 1, 0] },
    { kind: "face", skin: "trim", tint: TRIM, corners: [[33.6, WALL, 32.7], [37.3, WALL, 32.7], [37.3, WALL, 34.8], [33.6, WALL, 34.8]], facing: [0, 1, 0] },
    { kind: "face", skin: "trim", tint: TRIM, corners: [[49.5, WALL, 32.4], [54.4, WALL, 32.4], [54.4, WALL, 35.7], [49.5, WALL, 35.7]], facing: [0, 1, 0] },
  );
  shapes.push(
    { kind: "box", skin: "ashlar", tint: CREAM, along: [33.6, 37.3], out: [32.7, 34.8], bottom: WALL, top: TOWER },
    { kind: "box", skin: "ashlar", tint: CREAM, along: [49.5, 54.4], out: [32.4, 35.7], bottom: WALL, top: TOWER },
  );
  shapes.push(...drum(high), ...canopy(high));
  return shapes;
};
