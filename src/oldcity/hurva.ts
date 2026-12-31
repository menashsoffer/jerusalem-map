import type { Opening, Rgb, Shape, Spot } from "./shapeList";

// The Hurva Synagogue in the Jewish Quarter. Instinct wrote it for this map; Claude fitted it to the two photos below.
// Axes: along = east, out = south, up = metres above the ground, from the corner of the mapped outline.
//
// Sources, read on 2026-12-31:
//   24 m to the top of the dome, a hall of about 15.5 by 14 m, 12 windows around the base of the dome,
//   window arches 12.5 m high: English Wikipedia, "Hurva Synagogue".
//   16 m to the top of the great arches: Hebrew Wikipedia, read by Instinct, not read again here.
// Looked at, not copied: "Hahurva Mertz 2010.jpg" (Ranbar, CC BY-SA 3.0) and "Hurva Synagogue 01.jpg" (Immanuel Giel, CC BY-SA 4.0),
// on Wikimedia Commons: one wide arch on each side with three windows in it, square corner towers with a small window
// and a flat top, a balcony with a railing under the drum, a low white dome. Everything else is an estimate.

/** Metres from the ground to the top of the dome. */
export const HURVA_TOP_M = 24;
/** The corner of the mapped outline, with "along" to the east and "out" to the south. */
export const HURVA_PLACE = { x: 1340.4, y: 766.7, z: 839.1, along: [1, 0], side: 1 } as const;
/** The ground that it takes up. */
export const HURVA_SOLID = [[1, 35.8, 0.2, 21.8]] as const;

const STONE: Rgb = [0.86, 0.8, 0.68], TRIM: Rgb = [0.9, 0.85, 0.75], WHITE: Rgb = [0.93, 0.92, 0.88], IRON: Rgb = [0.1, 0.1, 0.11], WOOD: Rgb = [0.3, 0.2, 0.12], ROUGH: Rgb = [0.84, 0.74, 0.58];

/** The mapped outline. It is about twice as large as the hall, so the hall stands on a terrace of this shape. */
const TERRACE: readonly Spot[] = [[2.1, 0], [36.1, 0.5], [35.4, 22.8], [0, 21]];
const TERRACE_TOP = 3.5; // the arches are 12.5 m high and end at 16 m
const SILL = TERRACE_TOP - 0.05; // under the paving, or the two flicker
const A0 = 11, A1 = 28.5, O0 = 3, O1 = 19, MIDDLE: Spot = [(A0 + A1) / 2, (O0 + O1) / 2]; // the hall and a metre of wall on each side
const ARCH_TOP = 16, BODY_TOP = 16.4, TOWER_TOP = 17.6, TOWER = 3.2, PROUD = 0.35, RECESS = 0.9;
const DRUM = 6.5, DRUM_TOP = 19.8, BALCONY = 1.15, FLOOR = 16.75;

type Corners = [Spot, Spot, Spot];
/** The four sides of a rectangle as [from, to, a spot in front]: west, east, north, south. */
const sidesOf = (a0: number, a1: number, o0: number, o1: number): readonly Corners[] => [
  [[a0, o0], [a0, o1], [a0 - 1, o0]], [[a1, o0], [a1, o1], [a1 + 1, o0]], [[a0, o0], [a1, o0], [a0, o0 - 1]], [[a0, o1], [a1, o1], [a0, o1 + 1]],
];
const floor = (skin: "trim" | "ashlar" | "rough", tint: Rgb, [a0, a1]: Spot, [o0, o1]: Spot, up: number, turn: 1 | -1 = 1): Shape =>
  ({ kind: "face", skin, tint, corners: [[a0, up, o0], [a1, up, o0], [a1, up, o1], [a0, up, o1]], facing: [0, turn, 0] });

/** One side of the hall: a wide arch, and three windows in the wall behind it. */
function side([from, to, outer]: Corners, inner: Corners, hasDoor: boolean, isFine: boolean): Shape[] {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), depth = Math.hypot(inner[1][0] - inner[0][0], inner[1][1] - inner[0][1]), wide = length - 2 * (TOWER - PROUD) - 0.5;
  const windows: Opening[] = [-1, 0, 1].map((step) => ({ at: depth / 2 + step * wide * 0.29, sill: 7.6, wide: 1.35, tall: step === 0 ? 4.1 : 3.7, head: "round", fill: "window" }));
  const low: Opening[] = hasDoor ? [{ at: depth / 2, sill: SILL, wide: 1.9, tall: 2.95, head: "round", fill: "wood", hasSill: false }] : [];
  return [
    { kind: "wall", skin: "ashlar", tint: STONE, from, to, outer, bottom: TERRACE_TOP - 0.1, top: BODY_TOP, openings: [{ at: length / 2, sill: SILL, wide, tall: ARCH_TOP - 0.45 - SILL, head: "round", deep: RECESS, fill: "none", surround: isFine ? 0.42 : 0.3 }] },
    { kind: "wall", skin: "ashlar", tint: STONE, from: inner[0], to: inner[1], outer: inner[2], bottom: TERRACE_TOP - 0.1, top: BODY_TOP, openings: [...low, ...windows] },
  ];
}

/** A square corner tower. Its two outer sides have a small window. */
function tower(a0: number, o0: number): Shape[] {
  const a1 = a0 + TOWER, o1 = o0 + TOWER, isWest = a0 < MIDDLE[0], isNorth = o0 < MIDDLE[1], pad = 0.14;
  const window: Opening[] = [{ at: TOWER / 2, sill: 13.6, wide: 0.85, tall: 2, head: "round", fill: "window" }];
  return [
    ...sidesOf(a0, a1, o0, o1).map(([from, to, outer], i): Shape => ({ kind: "wall", skin: "ashlar", tint: STONE, from, to, outer, bottom: TERRACE_TOP - 0.1, top: TOWER_TOP, openings: [isWest, !isWest, isNorth, !isNorth][i] ? window : [] })),
    { kind: "box", skin: "trim", tint: TRIM, along: [a0 - pad, a1 + pad], out: [o0 - pad, o1 + pad], bottom: TOWER_TOP - 0.05, top: TOWER_TOP + 0.25 },
    floor("trim", TRIM, [a0 - pad, a1 + pad], [o0 - pad, o1 + pad], TOWER_TOP - 0.05, -1),
  ];
}

const ring = (count: number, radius: number, start = 0): Spot[] => Array.from({ length: count }, (_, i): Spot => { const turn = start + (i / count) * Math.PI * 2; return [MIDDLE[0] + Math.cos(turn) * radius, MIDDLE[1] + Math.sin(turn) * radius]; });

/** The base of the dome with its 12 windows, the balcony around it, and the dome. */
function crown(isFine: boolean): Shape[] {
  const corners = ring(12, DRUM / Math.cos(Math.PI / 12), Math.PI / 12), round = isFine ? 36 : 24, edge = DRUM + BALCONY, posts = isFine ? 72 : 24;
  const rail = (up: number): Shape => ({ kind: "turned", skin: "metal", tint: IRON, middle: MIDDLE, sides: round, profile: [[edge - 0.09, up], [edge - 0.03, up], [edge - 0.03, up + 0.06], [edge - 0.09, up + 0.06], [edge - 0.09, up]] });
  return [
    ...corners.map((from, i): Shape => {
      const to = corners[(i + 1) % 12], length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      return { kind: "wall", skin: "ashlar", tint: STONE, from, to, outer: [from[0] * 2 - MIDDLE[0], from[1] * 2 - MIDDLE[1]], bottom: BODY_TOP - 0.1, top: DRUM_TOP, openings: [{ at: length / 2, sill: FLOOR + 0.1, wide: 1.05, tall: 2, head: "round", fill: "window", hasSill: false }] };
    }),
    { kind: "turned", skin: "trim", tint: WOOD, middle: MIDDLE, sides: round, profile: [[DRUM - 0.1, FLOOR - 0.3], [edge, FLOOR - 0.16], [edge, FLOOR], [DRUM - 0.1, FLOOR]] },
    rail(FLOOR + 0.98), rail(FLOOR + 0.12),
    ...ring(posts, edge - 0.06).map((middle): Shape => ({ kind: "turned", skin: "metal", tint: IRON, middle, sides: 4, profile: [[0.022, FLOOR], [0.022, FLOOR + 1]] })),
    { kind: "turned", skin: "trim", tint: TRIM, middle: MIDDLE, sides: round, profile: [[DRUM - 0.1, DRUM_TOP - 0.1], [DRUM + 0.42, DRUM_TOP], [DRUM + 0.42, DRUM_TOP + 0.2], [DRUM - 0.3, DRUM_TOP + 0.2]] },
    { kind: "turned", skin: "trim", tint: WHITE, middle: MIDDLE, sides: round, profile: Array.from({ length: 9 }, (_, i) => { const turn = (i / 8) * (Math.PI / 2); return [i === 8 ? 0 : (DRUM + 0.02) * Math.cos(turn), DRUM_TOP + 0.15 + (HURVA_TOP_M - DRUM_TOP - 0.15) * Math.sin(turn)] as const; }) },
  ];
}

export function buildHurva(detail: "low" | "high"): Shape[] {
  const isFine = detail === "high", outside = sidesOf(A0, A1, O0, O1), inside = sidesOf(A0 + RECESS, A1 - RECESS, O0 + RECESS, O1 - RECESS), post = isFine ? 1.7 : 3.4;
  const shapes: Shape[] = [{ kind: "prism", skin: "rough", tint: ROUGH, ring: TERRACE, bottom: -2, top: TERRACE_TOP }];
  outside.forEach((face, i) => shapes.push(...side(face, inside[i], i === 0, isFine)));
  shapes.push(floor("ashlar", STONE, [A0, A1], [O0, O1], BODY_TOP));
  for (const a of [A0 - PROUD, A1 + PROUD - TOWER]) for (const o of [O0 - PROUD, O1 + PROUD - TOWER]) shapes.push(...tower(a, o));
  shapes.push(...crown(isFine));
  // A railing just inside the edge of the terrace.
  const edge = TERRACE.map(([along, out]): Spot => [along + (along < MIDDLE[0] ? 0.25 : -0.25), out + (out < MIDDLE[1] ? 0.25 : -0.25)]);
  edge.forEach((from, i) => {
    const to = edge[(i + 1) % edge.length], [da, db] = [to[0] - from[0], to[1] - from[1]], count = Math.round(Math.hypot(da, db) / post);
    for (const up of [0.95, 0.5]) for (const facing of [1, -1]) shapes.push({
      kind: "face", skin: "metal", tint: IRON, facing: [-db * facing, 0, da * facing],
      corners: [[from[0], TERRACE_TOP + up, from[1]], [to[0], TERRACE_TOP + up, to[1]], [to[0], TERRACE_TOP + up + 0.06, to[1]], [from[0], TERRACE_TOP + up + 0.06, from[1]]],
    });
    for (let k = 0; k < count; k++) shapes.push({ kind: "turned", skin: "metal", tint: IRON, middle: [from[0] + (da * k) / count, from[1] + (db * k) / count], sides: 4, profile: [[0.03, TERRACE_TOP], [0.03, TERRACE_TOP + 1]] });
  });
  return shapes;
}
