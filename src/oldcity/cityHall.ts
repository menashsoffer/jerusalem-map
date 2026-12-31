import type { Opening, Rgb, Shape, Skin, Spot } from "./shapeList";

// The main Jerusalem City Hall on Safra Square. Personal map of Menash, not a municipal site: no emblem and no lettering.
// Axes: along runs along the facade, roughly east; out runs roughly south. Plaza front is out 32.7 to 34, north side out 0.
// Zero is the plaza level. In the east the ground is about 4 m lower, so the walls start at -5 m.
// Sources, read on 2026-12-31: six storeys, Jack Diamond and Kolker, Kolker, Epstein, opened 1993, English Wikipedia, "Safra Square".
// Outline from OpenStreetMap, as given in the task check. Heights are estimates from photographs: wall 17.5 m, towers 22.5 m, canopy 19.5 m.
// No written height was found. The north drum around (50, 9), radius about 8 m, is an estimate from an aerial photograph.
// Bay width 7.4 m, ground openings 5 m by 6 m, and paired windows 2.2 m by 8.2 m are from the task. Stripe and balcony sizes are estimates, not verified.
// Looked at, not copied, on Wikimedia Commons: "117876 safra square jerusalem city hall jerusalem PikiWiki Israel.jpg" (Baruch Niv, CC BY 2.5),
// "Jerusalem, Kikar Safra, City hall 01.jpg" (Daniel Baránek, CC BY-SA 3.0), "City Hall Jerusalem IMG 9805.jpg" (CC BY-SA 4.0),
// "WikiAir IL-13-06 024 - Jerusalem.JPG" (Neukoln, CC BY-SA 3.0).

/** Metres from the plaza to the top of the towers. Estimate from photographs. */
export const CITY_HALL_TOP_M = 22.5;

const CREAM: Rgb = [0.9, 0.86, 0.76];
const PINK: Rgb = [0.86, 0.74, 0.66];
const TRIM: Rgb = [0.92, 0.88, 0.8];
const GLASS: Rgb = [0.55, 0.68, 0.78];
const METAL: Rgb = [0.42, 0.5, 0.58];
const DOME: Rgb = [0.38, 0.44, 0.5];
const IRON: Rgb = [0.22, 0.24, 0.26];

const OUTLINE: readonly Spot[] = [
  [72.3, 0], [72.3, 33.9], [54.4, 34], [54.4, 35.7], [49.5, 35.6], [49.5, 32.4], [47.8, 32.5], [45.2, 33.8],
  [43.4, 33.7], [40.1, 32.2], [37.3, 32.2], [37.3, 34.7], [33.6, 34.8], [33.6, 32.7], [-3.2, 32.7], [-3.3, 3.7], [0, 3.6], [0, 0],
];
const BOTTOM = -5, GROUND = 6.2, TERRACE = 15.15, WALL = 17.5, CANOPY = 19.5, TOWER = 22.5; // heights: estimates from photographs
const DRUM: Spot = [50, 9], DRUM_R = 8, DRUM_TOP = 18.8, DOME_TOP = 21.4; // drum place and radius: estimate from an aerial photograph
const RECESS = 0.85; // glass storey inset: estimate, not verified
const STRIPES = [0.85, 3.55, 4.65, 5.55] as const; // pink stripe heights: estimates, not verified

type Role = "eastSide" | "eastBay" | "eastTower" | "entrance" | "westTower" | "westBay" | "westSide" | "notch" | "north";
const ROLES: readonly Role[] = [
  "eastSide", "eastBay", "eastTower", "eastTower", "eastTower", "entrance", "entrance", "entrance", "entrance", "entrance",
  "westTower", "westTower", "westTower", "westBay", "westSide", "notch", "notch", "north",
];

const lengthOf = (from: Spot, to: Spot): number => Math.hypot(to[0] - from[0], to[1] - from[1]);

const signedArea = (ring: readonly Spot[]): number =>
  ring.reduce((sum, [along, out], i) => sum + along * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * out, 0);

/** Outward point from the outline winding. A positive signed area is counter-clockwise, so the outside is to the right. */
const outward = (from: Spot, to: Spot, ring: readonly Spot[] = OUTLINE): Spot => {
  const mid: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const da = to[0] - from[0], dout = to[1] - from[1], size = lengthOf(from, to) || 1;
  const turn = signedArea(ring) >= 0 ? 1 : -1;
  return [mid[0] + (turn * dout) / size, mid[1] - (turn * da) / size];
};

const wall = (skin: Skin, tint: Rgb, from: Spot, to: Spot, bottom: number, top: number, openings: readonly Opening[] = [], ring: readonly Spot[] = OUTLINE): Shape =>
  ({ kind: "wall", skin, tint, from, to, outer: outward(from, to, ring), bottom, top, openings });

const bayOpenings = (length: number, bays: number): Opening[] => {
  const openings: Opening[] = [];
  for (let i = 0; i < bays; i++) {
    const mid = ((i + 0.5) * length) / bays;
    openings.push({ at: mid, sill: 0.08, wide: 5, tall: 6, head: "flat", fill: "dark", deep: 0.42 });
    for (const shift of [-1.35, 1.35]) openings.push({ at: mid + shift, sill: 6.55, wide: 2.2, tall: 8.2, head: "flat", fill: "window", deep: 0.22, hasSill: true });
  }
  return openings;
};

const pairsOn = (length: number, sill: number, skip: readonly (readonly [number, number])[] = []): Opening[] => {
  const count = Math.max(1, Math.floor((length - 2.4) / 5.4)), openings: Opening[] = [];
  for (let i = 0; i < count; i++) {
    const mid = 1.2 + ((i + 0.5) * (length - 2.4)) / count;
    if (skip.some(([a0, a1]) => mid > a0 && mid < a1)) continue;
    for (const shift of [-1.3, 1.3]) openings.push({ at: mid + shift, sill, wide: 2.2, tall: 8.2, head: "flat", fill: "window", deep: 0.22, hasSill: true });
  }
  return openings;
};

const towerOpenings = (length: number): Opening[] =>
  length < 1.6 ? [] : [8.2, 11.5, 19.8].map((sill) => ({ at: length / 2, sill, wide: Math.min(1.3, length - 0.45), tall: 2.1, head: "flat" as const, fill: "window" as const, deep: 0.2 }));

const entranceOpenings = (length: number, central: boolean): Opening[] => {
  const windows: Opening[] = length < 1.5 ? [] : [9.3, 12.1].map((sill) => ({
    at: length / 2, sill, wide: Math.min(2.2, length - 0.45), tall: 2.2, head: "flat" as const, fill: "window" as const, deep: 0.55, hasSill: true,
  }));
  if (!central || length < 1.5) return windows;
  return [{ at: length / 2, sill: 0.08, wide: Math.min(3.2, length - 0.4), tall: Math.min(8.4, TERRACE - 0.4), head: "flat", fill: "dark", deep: 0.55 }, ...windows];
};

const openingsFor = (role: Role, from: Spot, to: Spot, high: boolean): Opening[] => {
  const length = lengthOf(from, to);
  if (role === "westBay") return bayOpenings(length, 5);
  if (role === "eastBay") return bayOpenings(length, 2);
  if (role === "eastTower" || role === "westTower") return towerOpenings(length);
  if (role === "entrance") return entranceOpenings(length, from[0] === 43.4 && to[0] === 40.1);
  if (role === "north") return pairsOn(length, 6.55, high ? [[41, 59]] : [[42, 58]]);
  if (role === "eastSide" || role === "westSide") return pairsOn(length, 6.55);
  if (length > 2.4) return [{ at: length / 2, sill: 8.4, wide: Math.min(1.2, length - 0.5), tall: 2.4, head: "flat", fill: "window", deep: 0.2 }];
  return [];
};

const insetRing = (ring: readonly Spot[], dist: number): Spot[] =>
  ring.map((point, i) => {
    const prev = ring[(i + ring.length - 1) % ring.length], next = ring[(i + 1) % ring.length];
    const inward = (from: Spot, to: Spot): Spot => {
      const da = to[0] - from[0], dout = to[1] - from[1], size = lengthOf(from, to) || 1;
      const turn = signedArea(ring) >= 0 ? 1 : -1;
      return [(-turn * dout) / size, (turn * da) / size];
    };
    const a = inward(prev, point), b = inward(point, next);
    let nx = a[0] + b[0], ny = a[1] + b[1];
    const size = Math.hypot(nx, ny) || 1;
    nx /= size; ny /= size;
    const fit = nx * a[0] + ny * a[1] || 1;
    return [point[0] + (nx * dist) / fit, point[1] + (ny * dist) / fit];
  });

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
  const left = [...ring], faces: Shape[] = [], tri = (a: Spot, b: Spot, c: Spot): Shape =>
    ({ kind: "face", skin, tint, corners: [[a[0], up, a[1]], [b[0], up, b[1]], [c[0], up, c[1]]], facing: [0, 1, 0] });
  for (let guard = 0; left.length > 3 && guard < 80; guard++) {
    const ear = left.findIndex((_, i) => isEar(left, i));
    if (ear < 0) break;
    faces.push(tri(left[(ear + left.length - 1) % left.length], left[ear], left[(ear + 1) % left.length]));
    left.splice(ear, 1);
  }
  if (left.length === 3) faces.push(tri(left[0], left[1], left[2]));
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

const grating = (from: Spot, to: Spot, opening: Opening): Shape[] => {
  const length = lengthOf(from, to), da = (to[0] - from[0]) / length, dout = (to[1] - from[1]) / length;
  const outer = outward(from, to), mid: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const nx = outer[0] - mid[0], ny = outer[1] - mid[1], size = Math.hypot(nx, ny) || 1, pad = -0.16;
  const bars: Shape[] = [];
  const bar = (at: number, sill: number, wide: number, tall: number): void => {
    const a = from[0] + da * at + (nx / size) * pad, o = from[1] + dout * at + (ny / size) * pad;
    bars.push({
      kind: "face", skin: "metal", tint: IRON,
      corners: [[a - da * wide / 2, sill, o - dout * wide / 2], [a + da * wide / 2, sill, o + dout * wide / 2], [a + da * wide / 2, sill + tall, o + dout * wide / 2], [a - da * wide / 2, sill + tall, o - dout * wide / 2]],
      facing: [nx, 0, ny],
    });
  };
  for (const shift of [-1.75, -1.05, -0.35, 0.35, 1.05, 1.75]) bar(opening.at + shift, opening.sill + 0.12, 0.08, opening.tall - 0.24);
  for (const up of [1.46, 2.46, 3.46, 4.46]) bar(opening.at, opening.sill + up, opening.wide, 0.08);
  for (const side of [-1, 1]) {
    const at = opening.at + side * opening.wide / 2, sill = opening.sill + 0.12, tall = opening.tall - 0.24;
    const innerA = from[0] + da * at + (nx / size) * pad, innerO = from[1] + dout * at + (ny / size) * pad;
    const wallA = from[0] + da * at, wallO = from[1] + dout * at;
    bars.push({
      kind: "face", skin: "metal", tint: IRON,
      corners: [[innerA, sill, innerO], [wallA, sill, wallO], [wallA, sill + tall, wallO], [innerA, sill + tall, innerO]],
      facing: [-da * side, 0, -dout * side],
    });
  }
  return bars;
};

const onWall = (from: Spot, to: Spot, along: number): Spot => {
  const t = (along - from[0]) / ((to[0] - from[0]) || 1);
  return [along, from[1] + t * (to[1] - from[1])];
};

const balcony = (from: Spot, to: Spot, along: number, up: number): Shape[] => {
  const back = onWall(from, to, along), outer = outward(from, to);
  const nx = outer[0] - (from[0] + to[0]) / 2, ny = outer[1] - (from[1] + to[1]) / 2, size = Math.hypot(nx, ny) || 1;
  const length = lengthOf(from, to), da = (to[0] - from[0]) / length, dout = (to[1] - from[1]) / length, reach = 1.15;
  const half = Math.min(1.45, along - Math.min(from[0], to[0]) - 0.08, Math.max(from[0], to[0]) - along - 0.08);
  const corner = (side: number, out: number): readonly [number, number, number] => [
    back[0] + da * side * half + (nx / size) * out, up, back[1] + dout * side * half + (ny / size) * out,
  ];
  const inner = -0.06, low = up - 0.14;
  const down = (side: number, out: number): readonly [number, number, number] => { const [a, , o] = corner(side, out); return [a, low, o]; };
  const edge = (side: number): Shape => ({
    kind: "face", skin: "trim", tint: TRIM, facing: [da * side, 0, dout * side],
    corners: [corner(side, inner), corner(side, reach), down(side, reach), down(side, inner)],
  });
  return [
    { kind: "face", skin: "trim", tint: TRIM, corners: [corner(-1, inner), corner(1, inner), corner(1, reach), corner(-1, reach)], facing: [0, 1, 0] },
    { kind: "face", skin: "trim", tint: TRIM, corners: [down(-1, inner), down(-1, reach), down(1, reach), down(1, inner)], facing: [0, -1, 0] },
    { kind: "face", skin: "trim", tint: TRIM, corners: [corner(-1, reach), corner(1, reach), down(1, reach), down(-1, reach)], facing: [nx, 0, ny] },
    edge(-1), edge(1),
    { kind: "face", skin: "metal", tint: IRON, corners: [corner(-1, reach), corner(1, reach), [corner(1, reach)[0], up + 1.02, corner(1, reach)[2]], [corner(-1, reach)[0], up + 1.02, corner(-1, reach)[2]]], facing: [nx, 0, ny] },
  ];
};

const inside = (ring: readonly Spot[], along: number, out: number): boolean =>
  ring.reduce((is, [a1, o1], i) => {
    const [a2, o2] = ring[(i + 1) % ring.length];
    return o1 > out !== o2 > out && along < ((a2 - a1) * (out - o1)) / (o2 - o1) + a1 ? !is : is;
  }, false);

const roofOut = (ring: readonly Spot[], along: number): number => {
  let best = -2;
  for (let out = 28; out < 36; out += 0.05) if (inside(ring, along, out)) best = out;
  return best;
};

const canopy = (high: boolean, roof: readonly Spot[]): Shape[] => {
  const spans: readonly (readonly [number, number])[] = [[-3.2, 33.6], [37.3, 49.5], [54.4, 72.3]];
  const shapes: Shape[] = [];
  const stepAlong = high ? 2.2 : 4.4, stepOut = high ? 0.7 : 1.3;
  const bar = (along: readonly [number, number], out: readonly [number, number]): void => {
    if (along[1] - along[0] < 0.05 || out[1] - out[0] < 0.05) return;
    shapes.push(
      { kind: "box", skin: "metal", tint: METAL, along, out, bottom: CANOPY - 0.12, top: CANOPY },
      { kind: "face", skin: "metal", tint: METAL, corners: [[along[0], CANOPY - 0.12, out[0]], [along[1], CANOPY - 0.12, out[0]], [along[1], CANOPY - 0.12, out[1]], [along[0], CANOPY - 0.12, out[1]]], facing: [0, -1, 0] },
      { kind: "face", skin: "metal", tint: METAL, corners: [[along[0], CANOPY - 0.01, out[0]], [along[0], CANOPY - 0.01, out[1]], [along[1], CANOPY - 0.01, out[1]], [along[1], CANOPY - 0.01, out[0]]], facing: [0, 1, 0] },
    );
  };
  for (const [a0, a1] of spans) {
    const columns = [a0 + 1.4, (a0 + a1) / 2, a1 - 1.4];
    const rear = Math.min(...columns.map((along) => roofOut(roof, along))) - 0.28;
    for (let along = a0; along + 0.1 <= a1 + 1e-6; along += stepAlong) bar([along, along + 0.1], [rear, 36.5]);
    bar([a1 - 0.1, a1], [rear, 36.5]);
    for (let out = rear; out + 0.1 <= 36.5 + 1e-6; out += stepOut) bar([a0, a1], [out, out + 0.1]);
    bar([a0, a1], [36.4, 36.5]);
    for (const along of columns) {
      const post: readonly [number, number] = [along - 0.07, along + 0.07], stand: readonly [number, number] = [rear - 0.07, rear + 0.07];
      shapes.push(
        { kind: "box", skin: "metal", tint: METAL, along: post, out: stand, bottom: WALL, top: CANOPY - 0.12 },
        { kind: "face", skin: "metal", tint: METAL, corners: [[post[0], WALL, stand[0]], [post[1], WALL, stand[0]], [post[1], WALL, stand[1]], [post[0], WALL, stand[1]]], facing: [0, -1, 0] },
      );
    }
  }
  return shapes;
};

const drum = (high: boolean): Shape[] => [
  { kind: "turned", skin: "ashlar", tint: CREAM, middle: DRUM, sides: high ? 20 : 12, profile: [[DRUM_R, BOTTOM], [DRUM_R, 18.3], [DRUM_R - 0.3, DRUM_TOP]] },
  { kind: "turned", skin: "ashlar", tint: CREAM, middle: DRUM, sides: high ? 20 : 12, profile: [[DRUM_R - 0.3, DRUM_TOP - 0.08], [DRUM_R - 0.3, DRUM_TOP], [0, DRUM_TOP]] },
  { kind: "turned", skin: "metal", tint: DOME, middle: DRUM, sides: high ? 20 : 12, profile: [[DRUM_R - 0.35, DRUM_TOP - 0.2], [DRUM_R - 1.6, 19.6], [4.2, 20.7], [0, DOME_TOP]] },
];

export const buildCityHall = (detail: "low" | "high"): Shape[] => {
  const high = detail === "high", shapes: Shape[] = [], glass = insetRing(OUTLINE, RECESS);
  OUTLINE.forEach((from, i) => {
    const to = OUTLINE[(i + 1) % OUTLINE.length], role = ROLES[i], openings = openingsFor(role, from, to, high);
    const tower = role === "eastTower" || role === "westTower";
    const stoneTop = tower ? TOWER : TERRACE;
    if (role === "entrance") shapes.push(wall("ashlar", CREAM, from, to, BOTTOM, TERRACE, openings));
    else {
      shapes.push(wall("ashlar", CREAM, from, to, BOTTOM, GROUND, openings.filter((opening) => opening.sill + opening.tall <= GROUND - 0.02)));
      shapes.push(wall("ashlar", CREAM, from, to, GROUND, stoneTop, openings.filter((opening) => opening.sill >= GROUND && opening.sill + opening.tall <= stoneTop - 0.02)));
    }
    if (tower) {
      const outer = outward(from, to), mid: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
      const nx = outer[0] - mid[0], ny = outer[1] - mid[1], size = Math.hypot(nx, ny) || 1;
      const da = (to[0] - from[0]) / lengthOf(from, to), dout = (to[1] - from[1]) / lengthOf(from, to);
      const backFrom: Spot = [from[0] - (nx / size) * 0.28 + da * 0.2, from[1] - (ny / size) * 0.28 + dout * 0.2];
      const backTo: Spot = [to[0] - (nx / size) * 0.28 - da * 0.2, to[1] - (ny / size) * 0.28 - dout * 0.2];
      shapes.push({ kind: "wall", skin: "ashlar", tint: CREAM, from: backTo, to: backFrom, outer: [mid[0] - (nx / size), mid[1] - (ny / size)], bottom: WALL - 0.05, top: TOWER });
    }
    if (role === "westBay" || role === "eastBay" || role === "north" || role === "eastSide" || role === "westSide" || role === "entrance") {
      shapes.push(...stripesOn(from, to, openings));
    }
    if (role === "westBay" || role === "eastBay") {
      for (const opening of openings.filter((item) => item.sill < 1)) shapes.push(...grating(from, to, opening));
    }
  });
  glass.forEach((from, i) => {
    const to = glass[(i + 1) % glass.length];
    if (lengthOf(from, to) >= 0.05) shapes.push(wall("glass", GLASS, from, to, TERRACE - 0.05, WALL, [], glass));
  });
  shapes.push(...roofFaces(OUTLINE, TERRACE, TRIM), ...roofFaces(glass, WALL, TRIM));
  const westTower: Spot[] = [[33.6, 32.7], [37.3, 32.2], [37.3, 34.8], [33.6, 34.8]], eastTower: Spot[] = [[49.5, 32.4], [54.4, 34], [54.4, 35.7], [49.5, 35.6]];
  shapes.push(wall("ashlar", CREAM, westTower[0], westTower[1], WALL - 0.05, TOWER, [], westTower), wall("ashlar", CREAM, eastTower[0], eastTower[1], WALL - 0.05, TOWER, [], eastTower), ...roofFaces(westTower, TOWER, CREAM, "ashlar"), ...roofFaces(eastTower, TOWER, CREAM, "ashlar"));
  for (const [from, to, along] of [[[43.4, 33.7], [40.1, 32.2], 41.2], [[45.2, 33.8], [43.4, 33.7], 44.3], [[47.8, 32.5], [45.2, 33.8], 47.4]] as const)
    shapes.push(...balcony(from, to, along, 9.15), ...balcony(from, to, along, 12.05));
  shapes.push(...drum(high), ...canopy(high, glass));
  return shapes;
};
