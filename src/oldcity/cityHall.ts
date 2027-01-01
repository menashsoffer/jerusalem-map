import type { Opening, Rgb, Shape, Skin, Spot } from "./shapeList";

// Grok wrote it for this map; Claude fitted the entrance, the towers and the canopy to the photographs named below.
// The main Jerusalem City Hall on Safra Square. A personal map, not a municipal site: no emblem and no lettering.
// Axes: the plan is turned. "Along" runs along the facade, roughly east. "Out" runs roughly south.
// The plaza front is at out 32.7 to 34, the north side at out 0. Zero is the plaza beside the entrance.
// The plaza rises about 1.2 m to the west and the ground falls about 2.5 m to the east and 4.5 m behind, so the walls
// start at -5 m and every ground opening starts at its own ground.
//
// Sources, read on 2026-12-31 and 2027-01-01:
//   Six storeys, architects Jack Diamond and Kolker, Kolker, Epstein, opened 1993: English Wikipedia, "Safra Square".
//   Outline: public/data/buildings.json, id 313d12ad-f508-4452-86d2-de7e85d7e0d5.
//   No written height was found. Heights and widths were worked out from the perspective of two of the photographs together,
//   with the mapped corners of the two towers as the measure: estimates, good to about 2 m in height.
//   The round drum stands where the map has a curve between the towers. Its radius and its top are estimates.
// Not verified: the north side, the short sides, and the eastern end of the front. The map draws about 9 m of it after the bay
// beside the eastern tower, but one photograph shows it ending about 3 m after that bay. It is built on the mapped outline, plain.
// Looked at, not copied: "117876 safra square jerusalem city hall jerusalem PikiWiki Israel.jpg" (Baruch Niv, CC BY 2.5),
// "Jerusalem, Kikar Safra, City hall 01.jpg" (Daniel Baránek, CC BY-SA 3.0),
// "City Hall Jerusalem IMG 9805.jpg" (ושמחת בחגך, CC BY-SA 4.0),
// "WikiAir IL-13-06 024 - Jerusalem.JPG" (Neukoln, CC BY-SA 3.0), on Wikimedia Commons.

/** Metres from the plaza to the top of the round drum. Estimate from photographs. */
export const CITY_HALL_TOP_M = 26;

const CREAM: Rgb = [0.8, 0.71, 0.57];
const PINK: Rgb = [0.66, 0.46, 0.38];
const TRIM: Rgb = [0.82, 0.75, 0.63];
const GLASS: Rgb = [0.55, 0.68, 0.78];
const METAL: Rgb = [0.2, 0.25, 0.3];
const RAIL: Rgb = [0.5, 0.57, 0.64];
const IRON: Rgb = [0.22, 0.24, 0.26];
const LINTEL: Rgb = [0.4, 0.48, 0.55];
const SCREEN: Rgb = [0.24, 0.28, 0.32];
const SCREEN_TALL = 1.9;

/** The front between the towers is flat in the photographs, though the map draws a curve there: that is the drum above it. */
const FLAT_FRONT: readonly [Spot, Spot] = [[49.5, 32.45], [37.3, 32.45]];
/** The mapped outline, with the front between the towers drawn straight. */
const OUTLINE: readonly Spot[] = [
  [72.3, 0], [72.3, 33.9], [54.4, 34], [54.4, 35.7], [49.5, 35.6], FLAT_FRONT[0], FLAT_FRONT[1], [37.3, 34.7], [33.6, 34.8], [33.6, 32.7], [-3.2, 32.7], [-3.3, 3.7], [0, 3.6], [0, 0],
];
const BOTTOM = -5, GROUND = 6.2, TERRACE = 20, WALL = 22, CANOPY = 22.5, TOWER = 25.2; // heights: estimates from photographs
const DRUM: Spot = [45, 26.8], DRUM_R = 5.3, DRUM_TOP = CITY_HALL_TOP_M;
/** The glass top floor, standing back behind the stone parapet. How far is an estimate. */
const TOP_FLOOR: readonly Spot[] = [[70.1, 2.2], [70.1, 30.6], [-1.1, 30.6], [-1.1, 5.8], [2.2, 5.8], [2.2, 2.2]];
const STRIPES = [0.85, 3.55, 4.65, 5.55] as const; // pink stripe heights: estimates
/** Ground of this map in front of the plaza side, [along, height], read from its terrain on 2027-01-01. */
const FRONT_GROUND: readonly (readonly [number, number])[] = [[-3.2, 0.43], [8.8, 0.94], [17.8, 1.22], [29.8, 0.84], [38.8, 0.45], [44.8, 0], [56.8, -0.92], [65.8, -1.82], [72.3, -2.53]];
const groundOn = (at: number): number => {
  const i = Math.max(1, FRONT_GROUND.findIndex(([along]) => along >= at)), [[a0, h0], [a1, h1]] = [FRONT_GROUND[i - 1], FRONT_GROUND[i]];
  return h0 + ((h1 - h0) * (at - a0)) / (a1 - a0);
};
/** Where an opening of this width starts, so that it reaches the ground at both of its edges. */
const sillAt = (along: number, wide: number): number => Math.min(groundOn(along - wide / 2), groundOn(along + wide / 2)) - 0.03;

type Role = "eastSide" | "eastBay" | "eastTower" | "entrance" | "westTower" | "westBay" | "westSide" | "notch" | "north";
const ROLES: readonly Role[] = [
  "eastSide", "eastBay", "eastTower", "eastTower", "eastTower", "entrance",
  "westTower", "westTower", "westTower", "westBay", "westSide", "notch", "notch", "north",
];

const lengthOf = (from: Spot, to: Spot): number => Math.hypot(to[0] - from[0], to[1] - from[1]);

const signedArea = (ring: readonly Spot[]): number =>
  ring.reduce((sum, [along, out], i) => {
    const [nextAlong, nextOut] = ring[(i + 1) % ring.length];
    return sum + along * nextOut - nextAlong * out;
  }, 0);

/** Outward point from the outline winding. A positive signed area is counter-clockwise, so the outside is to the right. */
const outward = (from: Spot, to: Spot, ring: readonly Spot[] = OUTLINE): Spot => {
  const mid: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const da = to[0] - from[0], dout = to[1] - from[1], size = lengthOf(from, to) || 1;
  const turn = signedArea(ring) >= 0 ? 1 : -1;
  return [mid[0] + (turn * dout) / size, mid[1] - (turn * da) / size];
};

const wall = (skin: Skin, tint: Rgb, from: Spot, to: Spot, bottom: number, top: number, openings: readonly Opening[] = [], ring: readonly Spot[] = OUTLINE): Shape =>
  ({ kind: "wall", skin, tint, from, to, outer: outward(from, to, ring), bottom, top, openings });

/** One bay of the plaza side: a screened opening on the ground and a pair of tall windows above it. The side runs from high to low "along". */
const bayOpenings = (start: number, bays: readonly number[]): Opening[] => bays.flatMap((along): Opening[] => {
  const at = start - along, sill = sillAt(along, 5);
  return [
    { at, sill, wide: 5, tall: 5.9 - sill, head: "flat", fill: "dark", deep: 0.28 },
    ...[-1.35, 1.35].map((shift): Opening => ({ at: at + shift, sill: 7.8, wide: 2.2, tall: 9.3, head: "flat", fill: "window", deep: 0.22, hasSill: true })),
  ];
});
const WEST_BAYS = [-3.2 + 3.68, -3.2 + 11.04, -3.2 + 18.4, -3.2 + 25.76, -3.2 + 33.12] as const, EAST_BAY = 61;

const pairsOn = (length: number, sill: number): Opening[] => {
  const count = Math.max(1, Math.floor((length - 2.4) / 5.4)), openings: Opening[] = [];
  for (let i = 0; i < count; i++) {
    const mid = 1.2 + ((i + 0.5) * (length - 2.4)) / count;
    for (const shift of [-1.3, 1.3]) openings.push({ at: mid + shift, sill, wide: 2.2, tall: 9.3, head: "flat", fill: "window", deep: 0.22, hasSill: true });
  }
  return openings;
};

const TOWER_SILLS = [8.4, 12.1, 15.9] as const;
/** The front of a tower: one column of small windows, a tall opening with a railing at the top, and a field of small holes at the foot. */
const towerFront = (length: number, foot: number, high: boolean): Opening[] => {
  const mid = length / 2, hole = { wide: 0.19, tall: 0.27, head: "flat", fill: "dark", deep: 0.2 } as const;
  return [
    ...TOWER_SILLS.map((sill): Opening => ({ at: mid, sill, wide: 0.8, tall: 1.25, head: "flat", fill: "window", deep: 0.25, hasSill: true })),
    { at: mid, sill: 18.9, wide: 1.5, tall: 3.1, head: "flat", fill: "dark", deep: 0.2 },
    ...(high ? [-0.54, -0.18, 0.18, 0.54].flatMap((shift) => Array.from({ length: 9 }, (_, i): Opening => ({ at: mid + shift, sill: foot + 0.45 + i * 0.52, ...hole }))) : []),
  ];
};
/** The western side of a tower, the one that the photographs show: one column of narrower windows. */
const towerSide = (length: number): Opening[] => TOWER_SILLS.map((sill): Opening => ({ at: length / 2, sill: sill + 0.1, wide: 0.5, tall: 1.15, head: "flat", fill: "window", deep: 0.25, hasSill: true }));

// Between the towers, as distances along the map: three columns of windows with stone between them, over a portal.
const GRID_COLUMNS = [41.85, 44.25, 46.8] as const, GRID_WIDE = 1.75, GRID_FLOORS = [7.6, 11.15, 14.7] as const, GRID_TALL = 3.25, PORTAL = { along: 44.5, wide: 5.2, top: 6.1 } as const;
const entranceOpenings = (start: number): Opening[] => {
  const sill = sillAt(PORTAL.along, PORTAL.wide);
  return [
    { at: start - PORTAL.along, sill, wide: PORTAL.wide, tall: PORTAL.top - sill, head: "flat", fill: "dark", deep: 0.9 },
    ...GRID_COLUMNS.flatMap((along) => GRID_FLOORS.map((floor): Opening => ({ at: start - along, sill: floor, wide: GRID_WIDE, tall: GRID_TALL, head: "flat", fill: "window", deep: 0.6 }))),
  ];
};

const openingsFor = (role: Role, from: Spot, to: Spot, high: boolean): Opening[] => {
  const length = lengthOf(from, to);
  if (role === "westBay") return bayOpenings(from[0], WEST_BAYS);
  if (role === "eastBay") return bayOpenings(from[0], [EAST_BAY]);
  if (role === "eastTower" || role === "westTower") {
    if (length > 3.2) return towerFront(length, sillAt((from[0] + to[0]) / 2, length), high);
    return to[1] < from[1] ? towerSide(length) : [];
  }
  if (role === "entrance") return entranceOpenings(from[0]);
  if (role === "north" || role === "eastSide" || role === "westSide") return pairsOn(length, 7.8);
  return [];
};

const isEar = (ring: readonly Spot[], i: number): boolean => {
  const n = ring.length, a = ring[(i + n - 1) % n], b = ring[i], c = ring[(i + 1) % n];
  const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (signedArea(ring) >= 0 ? cross <= 1e-8 : cross >= -1e-8) return false;
  const inside = (p: Spot): boolean => {
    const s1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const s2 = (c[0] - b[0]) * (p[1] - b[1]) - (c[1] - b[1]) * (p[0] - b[0]);
    const s3 = (a[0] - c[0]) * (p[1] - c[1]) - (a[1] - c[1]) * (p[0] - c[0]);
    return s1 >= -1e-8 && s2 >= -1e-8 && s3 >= -1e-8 || s1 <= 1e-8 && s2 <= 1e-8 && s3 <= 1e-8;
  };
  return ring.every((point, k) => k === i || k === (i + n - 1) % n || k === (i + 1) % n || !inside(point));
};

const roofFaces = (ring: readonly Spot[], up: number, tint: Rgb, skin: Skin = "trim"): Shape[] => {
  const left = [...ring], faces: Shape[] = [];
  let guard = 0;
  while (left.length > 3 && guard++ < 80) {
    const ear = left.findIndex((_, i) => isEar(left, i));
    if (ear < 0) break;
    const a = left[(ear + left.length - 1) % left.length], b = left[ear], c = left[(ear + 1) % left.length];
    faces.push({ kind: "face", skin, tint, corners: [[a[0], up, a[1]], [b[0], up, b[1]], [c[0], up, c[1]]], facing: [0, 1, 0] });
    left.splice(ear, 1);
  }
  if (left.length === 3) faces.push({ kind: "face", skin, tint, corners: [[left[0][0], up, left[0][1]], [left[1][0], up, left[1][1]], [left[2][0], up, left[2][1]]], facing: [0, 1, 0] });
  return faces;
};

const stripePiece = (from: Spot, to: Spot, up: number, a0: number, a1: number): Shape => {
  const length = lengthOf(from, to), da = (to[0] - from[0]) / length, dout = (to[1] - from[1]) / length;
  const outer = outward(from, to), mid: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const nx = outer[0] - mid[0], ny = outer[1] - mid[1], size = Math.hypot(nx, ny) || 1, pad = 0.06;
  const p = (at: number): Spot => [from[0] + da * at + (nx / size) * pad, from[1] + dout * at + (ny / size) * pad];
  const [s0, s1] = [p(a0), p(a1)];
  return { kind: "face", skin: "ashlar", tint: PINK, corners: [[s0[0], up, s0[1]], [s1[0], up, s1[1]], [s1[0], up + 0.28, s1[1]], [s0[0], up + 0.28, s0[1]]], facing: [nx, 0, ny] };
};

/** Pink stripes on the stone, split so they stop at each ground opening. */
const stripesOn = (from: Spot, to: Spot, openings: readonly Opening[]): Shape[] => {
  const length = lengthOf(from, to), shapes: Shape[] = [];
  for (const up of STRIPES) {
    const gaps = openings.filter((opening) => opening.sill < up + 0.28 && opening.sill + opening.tall > up)
      .map((opening) => [opening.at - opening.wide / 2, opening.at + opening.wide / 2] as const)
      .sort((a, b) => a[0] - b[0]);
    let cursor = 0;
    for (const [g0, g1] of gaps) {
      if (g0 - cursor > 0.12) shapes.push(stripePiece(from, to, up, cursor, g0));
      cursor = Math.max(cursor, g1);
    }
    if (length - cursor > 0.12) shapes.push(stripePiece(from, to, up, cursor, length));
  }
  return shapes;
};

/** What closes a ground opening: a metal lintel, a dense screen in its upper third and a few bars below. */
const grating = (from: Spot, to: Spot, opening: Opening): Shape[] => {
  const length = lengthOf(from, to), da = (to[0] - from[0]) / length, dout = (to[1] - from[1]) / length;
  const outer = outward(from, to), na = outer[0] - (from[0] + to[0]) / 2, no = outer[1] - (from[1] + to[1]) / 2;
  const plate = (at: number, low: number, wide: number, tall: number, pad: number, tint: Rgb): Shape => {
    const a = from[0] + da * at + na * pad, o = from[1] + dout * at + no * pad, half = wide / 2;
    return { kind: "face", skin: "metal", tint, corners: [[a - da * half, low, o - dout * half], [a + da * half, low, o + dout * half], [a + da * half, low + tall, o + dout * half], [a - da * half, low + tall, o - dout * half]], facing: [na, 0, no] };
  };
  const { at, sill, wide, tall } = opening, top = sill + tall, screen = top - SCREEN_TALL;
  return [
    plate(at, top + 0.02, wide + 0.7, 0.32, 0.07, LINTEL), plate(at, screen, wide, SCREEN_TALL, -0.12, SCREEN),
    ...[-1.7, -0.6, 0.6, 1.7].map((shift) => plate(at + shift, sill, 0.07, screen - sill, -0.2, IRON)), plate(at, screen - 1.7, wide, 0.07, -0.2, IRON),
  ];
};

/** A railing just behind the face of the wall, across the foot of an opening. People see it from both sides. */
const railing = (from: Spot, to: Spot, { at, sill, wide }: Opening): Shape[] => {
  const length = lengthOf(from, to), da = (to[0] - from[0]) / length, dout = (to[1] - from[1]) / length;
  const outer = outward(from, to), na = outer[0] - (from[0] + to[0]) / 2, no = outer[1] - (from[1] + to[1]) / 2;
  const post = (shift: number, up: number): readonly [number, number, number] => [from[0] + da * (at + shift) - na * 0.06, up, from[1] + dout * (at + shift) - no * 0.06], half = wide / 2;
  return ([1, -1] as const).map((side): Shape => ({ kind: "face", skin: "metal", tint: RAIL, corners: [post(-half, sill + 0.05), post(half, sill + 0.05), post(half, sill + 1.05), post(-half, sill + 1.05)], facing: [na * side, 0, no * side] }));
};

/** The plain stone beam over the portal, a little in front of the wall. */
const portalBeam = (): Shape[] => {
  const along = [PORTAL.along - 3.3, PORTAL.along + 3.3] as const, out = [FLAT_FRONT[0][1] - 0.1, FLAT_FRONT[0][1] + 0.16] as const;
  return [
    { kind: "box", skin: "trim", tint: TRIM, along, out, bottom: PORTAL.top, top: 7.45 },
    { kind: "face", skin: "trim", tint: TRIM, corners: [[along[0], PORTAL.top, out[0]], [along[1], PORTAL.top, out[0]], [along[1], PORTAL.top, out[1]], [along[0], PORTAL.top, out[1]]], facing: [0, -1, 0] },
  ];
};

/** The metal canopy over the top floor. The photographs show close slats, which are drawn as one sheet on beams. */
const canopy = (high: boolean): Shape[] => {
  const spans: readonly (readonly [number, number])[] = [[-3.2, 33.6], [37.3, 49.5], [54.4, 72.3]], shapes: Shape[] = [];
  const box = (along: readonly [number, number], out: readonly [number, number], bottom: number, top: number): void => void shapes.push({ kind: "box", skin: "metal", tint: METAL, along, out, bottom, top });
  for (const [a0, a1] of spans) {
    const columns = [a0 + 1.4, (a0 + a1) / 2, a1 - 1.4], rear = TOP_FLOOR[1][1] - 0.3;
    box([a0 + 0.05, a1 - 0.05], [rear, 36.5], CANOPY - 0.1, CANOPY);
    // A box has no underside, and people stand below this one.
    shapes.push({ kind: "face", skin: "metal", tint: METAL, corners: [[a0 + 0.1, CANOPY - 0.1, rear + 0.05], [a1 - 0.1, CANOPY - 0.1, rear + 0.05], [a1 - 0.1, CANOPY - 0.1, 36.45], [a0 + 0.1, CANOPY - 0.1, 36.45]], facing: [0, -1, 0] });
    const beams = Math.max(3, Math.round((a1 - a0) / (high ? 2.4 : 4.8)));
    for (let i = 0; i < beams; i++) { const along = a0 + 0.2 + ((a1 - a0 - 0.55) * i) / (beams - 1); box([along, along + 0.15], [rear + 0.1, 36.4], CANOPY - 0.4, CANOPY - 0.05); }
    for (const along of columns) for (const shift of [-0.3, 0.2]) box([along + shift, along + shift + 0.13], [31.9, 32.05], TERRACE - 0.05, CANOPY - 0.05);
  }
  return shapes;
};

/** The round stone drum behind the front between the towers, higher than the canopy. Under the canopy it is glass. */
const drum = (high: boolean): Shape[] => {
  const sides = high ? 24 : 14;
  return [
    { kind: "turned", skin: "glass", tint: GLASS, middle: DRUM, sides, profile: [[DRUM_R, TERRACE - 0.05], [DRUM_R, WALL]] },
    { kind: "turned", skin: "ashlar", tint: CREAM, middle: DRUM, sides, profile: [[DRUM_R, WALL], [DRUM_R, DRUM_TOP - 0.1], [DRUM_R - 0.25, DRUM_TOP]] },
    { kind: "turned", skin: "trim", tint: TRIM, middle: DRUM, sides, profile: [[DRUM_R - 0.25, DRUM_TOP], [0, DRUM_TOP]] },
  ];
};

export const buildCityHall = (detail: "low" | "high"): Shape[] => {
  const high = detail === "high", shapes: Shape[] = [], glass = TOP_FLOOR;
  OUTLINE.forEach((from, i) => {
    const to = OUTLINE[(i + 1) % OUTLINE.length], role = ROLES[i], openings = openingsFor(role, from, to, high);
    const tower = role === "eastTower" || role === "westTower";
    const stoneTop = tower ? TOWER : TERRACE;
    {
      shapes.push(wall("ashlar", CREAM, from, to, BOTTOM, GROUND, openings.filter((opening) => opening.sill + opening.tall <= GROUND - 0.02)));
      shapes.push(wall("ashlar", CREAM, from, to, GROUND, stoneTop, openings.filter((opening) => opening.sill >= GROUND && opening.sill + opening.tall <= stoneTop - 0.02)));
    }
    if (role === "westBay" || role === "eastBay" || role === "north" || role === "eastSide" || role === "westSide" || role === "entrance") {
      shapes.push(...stripesOn(from, to, openings));
    }
    if (role === "westBay" || role === "eastBay") {
      for (const opening of openings.filter((item) => item.fill === "dark")) shapes.push(...grating(from, to, opening));
    }
    if (role === "entrance") for (const opening of openings.filter((item) => item.fill === "window")) shapes.push(...railing(from, to, opening));
    if (tower) for (const opening of openings.filter((item) => item.sill > 18)) shapes.push(...railing(from, to, opening));
  });
  glass.forEach((from, i) => {
    const to = glass[(i + 1) % glass.length];
    if (lengthOf(from, to) >= 0.05) shapes.push(wall("glass", GLASS, from, to, TERRACE - 0.05, WALL, [], glass));
  });
  shapes.push(...roofFaces(OUTLINE, TERRACE, TRIM), ...roofFaces(glass, WALL, TRIM));
  shapes.push(
    wall("ashlar", CREAM, [33.6, 32.7], [37.3, 32.45], TERRACE - 0.05, TOWER, [], [[33.6, 32.7], [37.3, 32.45], [37.3, 34.8], [33.6, 34.8]]),
    wall("ashlar", CREAM, [49.5, 32.45], [54.4, 34], TERRACE - 0.05, TOWER, [], [[49.5, 32.45], [54.4, 34], [54.4, 35.7], [49.5, 35.6]]),
    ...roofFaces([[33.6, 32.7], [37.3, 32.45], [37.3, 34.8], [33.6, 34.8]], TOWER, CREAM, "ashlar"),
    ...roofFaces([[49.5, 32.45], [54.4, 34], [54.4, 35.7], [49.5, 35.6]], TOWER, CREAM, "ashlar"),
  );
  shapes.push(...portalBeam(), ...drum(high), ...canopy(high));
  return shapes;
};
