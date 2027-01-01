import type { Opening, Rgb, Shape, Skin, Spot } from "./shapeList";
import { buildLion, LION_PAWS_M, LION_TOP_M } from "./lion";

// Grok wrote it for this map; Claude fitted the fronts to the photographs named below.
// The Generali Building at the corner of Jaffa Road and Queen Shlomzion Street, with the winged lion on the roof.
// Axes: (0, 0) is the northern corner of the narrow prow that faces the junction. "Out" runs along the prow
// from 0 to 10.4. "Along" runs from the prow into the building. The long Jaffa wall goes from (0, 0) to (43.5, -18.2).
// Zero is the ground at the prow. It falls toward the back, so the walls start at -2 m and every door starts at its own ground.
//
// Sources, read on 2026-12-31 and 2027-01-01:
//   Outline: public/data/buildings.json, id 529b8db7-0fe9-438e-9a52-1621b8825cd1.
//   Marcello Piacentini, 1935; five storeys and a six-storey rear wing: English Wikipedia, "Generali Building".
//   No written height was found. Heights and the rhythm of the long fronts were worked out from the perspective of the
//   photograph by zeevveez, with the mapped 10.4 m of the prow as the measure: estimates, good to about 1 m.
// Looked at, not copied, on Wikimedia Commons: "Generali building in Jerusalem.jpg" (Avi1111 dr. avishai teicher, CC BY-SA 4.0),
// "Generali Building Jaffa Street Jerusalem.jpg" (Rimonah Traub, CC BY-SA 3.0),
// "Winged Lion- Generali Building, Jerusalem (4404425560).jpg" (zeevveez, CC BY 2.0).
// Not verified: the rear and the short sides behind the wing, and how the windows of the wing go on there.

const SMOOTH: Rgb = [0.82, 0.75, 0.62];
const ROUGH: Rgb = [0.7, 0.62, 0.49];
const TRIM: Rgb = [0.84, 0.78, 0.66];

const BOTTOM = -2, ROUGH_TOP = 6.6, ROOF = 18.1, WING_TOP = 21.2;
const STOREYS = [ROUGH_TOP, 10.5, 14.2] as const; // three storeys of smooth stone, each on its band
/** Metres from the prow to the higher wing, on both long sides. */
const WING_AT = 32.5;
/** Where the stepped top of the prow ends, and how far the lion comes down to stand on it. */
const PAWS = 19.9, LION_DROP = LION_PAWS_M - PAWS;
/** Metres from the ground at the prow to the top of the lion. */
export const GENERALI_TOP_M = LION_TOP_M - LION_DROP;

const OUTLINE: readonly Spot[] = [[0, 0], [43.5, -18.2], [54.2, 9.1], [43.2, 16.1], [38.4, 16], [0, 10.4]];
const lengthOf = (from: Spot, to: Spot): number => Math.hypot(to[0] - from[0], to[1] - from[1]);
const between = (from: Spot, to: Spot, metres: number): Spot => { const part = metres / lengthOf(from, to); return [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]; };
const JAFFA_SPLIT = between(OUTLINE[0], OUTLINE[1], WING_AT), SIDE_SPLIT = between(OUTLINE[5], OUTLINE[4], WING_AT);

/** Ground of this map beside the long sides, [metres from the prow, height], read from its terrain on 2027-01-01. */
type Slope = readonly (readonly [number, number])[];
const JAFFA_GROUND: Slope = [[0, -0.02], [12, -0.1], [24, -0.39], [36, -0.83], [48, -1.25]], SIDE_GROUND: Slope = [[0, 0.09], [12, -0.02], [24, -0.12], [36, -0.42], [44, -0.65]];
const groundOn = (slope: Slope, at: number): number => {
  const i = Math.max(1, slope.findIndex(([metres]) => metres >= at)), [[m0, h0], [m1, h1]] = [slope[i - 1], slope[i]];
  return h0 + ((h1 - h0) * (at - m0)) / (m1 - m0);
};

/** A spot outside a side of the outline, whose corners run so that the outside is on the right. */
const outward = (from: Spot, to: Spot): Spot => {
  const size = lengthOf(from, to);
  return [(from[0] + to[0]) / 2 + (to[1] - from[1]) / size, (from[1] + to[1]) / 2 - (to[0] - from[0]) / size];
};
const wall = (skin: Skin, tint: Rgb, from: Spot, to: Spot, bottom: number, top: number, openings: readonly Opening[] = []): Shape =>
  ({ kind: "wall", skin, tint, from, to, outer: outward(from, to), bottom, top, openings });

/** A projecting storey band as a shallow closed slab: top, underside and outer face. */
const slab = (from: Spot, to: Spot, up: number): Shape[] => {
  const outer = outward(from, to), mid: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const da = outer[0] - mid[0], dout = outer[1] - mid[1], size = Math.hypot(da, dout) || 1, pad = 0.14, thick = 0.16;
  const a0 = from[0] + (da / size) * pad, o0 = from[1] + (dout / size) * pad, a1 = to[0] + (da / size) * pad, o1 = to[1] + (dout / size) * pad;
  const low = up - thick, high = up;
  return [
    { kind: "face", skin: "trim", tint: TRIM, corners: [[from[0], high, from[1]], [to[0], high, to[1]], [a1, high, o1], [a0, high, o0]], facing: [0, 1, 0] },
    { kind: "face", skin: "trim", tint: TRIM, corners: [[from[0], low, from[1]], [a0, low, o0], [a1, low, o1], [to[0], low, to[1]]], facing: [0, -1, 0] },
    { kind: "face", skin: "trim", tint: TRIM, corners: [[a0, low, o0], [a1, low, o1], [a1, high, o1], [a0, high, o0]], facing: [da, 0, dout] },
  ];
};

/** A box that people see from below: a box has no underside of its own. */
const shelf = (skin: Skin, tint: Rgb, along: readonly [number, number], out: readonly [number, number], bottom: number, top: number): Shape[] => [
  { kind: "box", skin, tint, along, out, bottom, top },
  { kind: "face", skin, tint, corners: [[along[0], bottom, out[0]], [along[1], bottom, out[0]], [along[1], bottom, out[1]], [along[0], bottom, out[1]]], facing: [0, -1, 0] },
];

const glass = (at: number, sill: number, wide: number, tall: number, deep: number, head: Opening["head"] = "flat"): Opening => ({ at, sill, wide, tall, head, fill: "window", deep });
const small = (at: number, sill: number): Opening => ({ ...glass(at, sill, 0.95, 1.6, 0.2), hasSill: true });

/** One of the two long fronts up to the wing. `at` counts from the prow: a shop door and four arches, and on each storey four loggias between two narrow windows. */
const longFront = (slope: Slope): Opening[] => {
  const door = (at: number, wide: number, top: number, head: Opening["head"]): Opening => { const sill = Math.min(groundOn(slope, at - wide / 2), groundOn(slope, at + wide / 2)) - 0.03; return glass(at, sill, wide, top - sill, 0.4, head); };
  return [
    door(3.6, 2.5, 3.4, "flat"), ...[9.6, 15.2, 20.9, 26.5].map((at) => door(at, 3.7, 5.5, "round")),
    ...STOREYS.flatMap((floor) => [
      ...[8.2, 13.7, 19.1, 24.5].map((at) => glass(at, floor + 0.15, 4.5, 2.4, 0.9)),
      ...[2.9, 29.6].map((at): Opening => ({ ...glass(at, floor + 0.5, 1.15, 1.8, 0.2), hasSill: true })),
    ]),
  ];
};
/** The higher wing: arched windows under the roof and three rows of small ones. Shops only on Jaffa Road. `start` is how far from the prow the wall begins. */
const wingFront = (length: number, slope: Slope | null, start: number): Opening[] => {
  const spread = (count: number, margin: number): number[] => Array.from({ length: count }, (_, i) => (count === 1 ? length / 2 : margin + ((length - 2 * margin) * i) / (count - 1)));
  const arched = spread(length > 12 ? 4 : length > 5 ? 2 : 1, length > 12 ? 3.4 : 1.7), columns = spread(length > 12 ? 3 : length > 5 ? 2 : 1, length > 12 ? 3.4 : 1.7);
  const shops = slope ? spread(3, 2.6).map((at) => { const sill = Math.min(groundOn(slope, start + at - 1.5), groundOn(slope, start + at + 1.5)) - 0.03; return glass(at, sill, 3, 3.3 - sill, 0.35); }) : [];
  return [...arched.map((at) => glass(at, 17.1, 1.35, 2.9, 0.35, "round")), ...columns.flatMap((at) => [6.4, 9.9, 13.4].map((sill) => small(at, sill))), ...shops];
};

/** The narrow front: a glazed entrance, and over it a deep recess on each storey. The raised letters above them are left out. */
const PROW_MIDDLE = 5.2, RECESS_WIDE = 4.4;
const prowOpenings = (): Opening[] => [
  glass(PROW_MIDDLE, -0.05, RECESS_WIDE, 3.35, 0.5), glass(PROW_MIDDLE, 3.7, RECESS_WIDE, 1.8, 0.5),
  ...STOREYS.map((floor) => glass(PROW_MIDDLE, floor + 0.15, RECESS_WIDE, 2.5, 0.95)),
];

const roofOver = (ring: readonly Spot[], up: number, tint: Rgb): Shape[] =>
  ring.slice(1, -1).map((corner, i): Shape => ({ kind: "face", skin: "trim", tint, corners: [[ring[0][0], up, ring[0][1]], [corner[0], up, corner[1]], [ring[i + 2][0], up, ring[i + 2][1]]], facing: [0, 1, 0] }));

const lowered = (shape: Shape, by: number): Shape => {
  if (shape.kind === "face") return { ...shape, corners: shape.corners.map(([along, up, out]) => [along, up - by, out] as const) };
  if (shape.kind === "turned") return { ...shape, profile: shape.profile.map(([radius, up]) => [radius, up - by] as const) };
  if (shape.kind === "box" || shape.kind === "prism") return { ...shape, bottom: shape.bottom - by, top: shape.top - by };
  throw new Error("the lion is made of faces, turned shapes, boxes and prisms");
};

export const buildGenerali = (detail: "low" | "high"): Shape[] => {
  const shapes: Shape[] = [], [north, farNorth, farSouth, rear, jog, south] = OUTLINE;
  const split = (openings: readonly Opening[], isRough: boolean): Opening[] => openings.filter(({ sill }) => sill < ROUGH_TOP === isRough);
  const sideLength = lengthOf(south, jog);
  // The outline runs the other way along Shlomzion Street, so there the distances from the prow are turned round.
  const jaffa = longFront(JAFFA_GROUND), side = longFront(SIDE_GROUND).map((opening) => ({ ...opening, at: WING_AT - opening.at }));
  for (const [from, to, openings] of [[north, JAFFA_SPLIT, jaffa], [SIDE_SPLIT, south, side], [south, north, prowOpenings()]] as const) {
    shapes.push(wall("rough", ROUGH, from, to, BOTTOM, ROUGH_TOP, split(openings, true)), wall("ashlar", SMOOTH, from, to, ROUGH_TOP, ROOF, split(openings, false)));
    for (const up of [...STOREYS, ROOF]) shapes.push(...slab(from, to, up));
  }
  for (const [from, to, slope] of [[JAFFA_SPLIT, farNorth, JAFFA_GROUND], [farNorth, farSouth, null], [farSouth, rear, null], [rear, jog, null], [jog, SIDE_SPLIT, null]] as const)
    shapes.push(wall("rough", ROUGH, from, to, BOTTOM, WING_TOP, wingFront(lengthOf(from, to), slope, slope ? WING_AT : sideLength)), ...slab(from, to, 16.6));
  // The face of the wing above the lower roof.
  shapes.push({ kind: "wall", skin: "rough", tint: ROUGH, from: JAFFA_SPLIT, to: SIDE_SPLIT, outer: [20, 0], bottom: ROOF - 0.05, top: WING_TOP });
  shapes.push(...roofOver([north, JAFFA_SPLIT, SIDE_SPLIT, south], ROOF, TRIM), ...roofOver([JAFFA_SPLIT, farNorth, farSouth, rear, jog, SIDE_SPLIT], WING_TOP, ROUGH));
  // Balconies on the two lower storeys of the prow, and the canopy over its entrance.
  for (const up of STOREYS.slice(0, 2)) shapes.push(...shelf("trim", TRIM, [-0.5, 0.05], [PROW_MIDDLE - RECESS_WIDE / 2 - 0.1, PROW_MIDDLE + RECESS_WIDE / 2 + 0.1], up - 0.95, up + 0.1));
  shapes.push(...shelf("metal", [0.12, 0.13, 0.15], [-0.95, 0.05], [PROW_MIDDLE - 2.6, PROW_MIDDLE + 2.6], 3.34, 3.66));
  // The stepped stone that carries the lion.
  shapes.push({ kind: "box", skin: "trim", tint: TRIM, along: [0.12, 3.1], out: [2.3, 8.1], bottom: ROOF - 0.05, top: 19.1 }, { kind: "box", skin: "trim", tint: TRIM, along: [0.4, 2.9], out: [2.9, 7.4], bottom: 19.05, top: PAWS });
  shapes.push(...buildLion(detail).map((shape) => lowered(shape, LION_DROP)));
  return shapes;
};
