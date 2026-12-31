import type { Opening, Rgb, Shape, Skin, Spot } from "./shapeList";

// The Generali Building at the corner of Jaffa Road and Queen Shlomzion Street, with the winged lion on the roof.
// Axes: (0, 0) is the northern corner of the narrow prow that faces the junction. "Out" runs along the prow
// from 0 to 10.4. "Along" runs from the prow into the building. The long Jaffa wall goes from (0, 0) to (43.5, -18.2).
// Ground is 0 at the prow and falls toward the back, so the walls start at -2 m.
//
// Sources, read on 2026-12-31:
//   Outline: the task check and public/data/buildings.json, id 529b8db7-0fe9-438e-9a52-1621b8825cd1.
//   Marcello Piacentini, 1935; five storeys and a six-storey rear wing; rusticated ground floor with arches,
//   smooth stone above; a projecting stone band at each storey: English Wikipedia, "Generali Building".
//   Heights are estimates from photographs, as given in the task: rusticated stone to 8 m, roof at 20.5 m,
//   lion with its base to 24.3 m, rear wing about 24 m. No written height was found.
//   The rear wing starts at along 38 m: estimate of the task author, not verified.
// Looked at, not copied: "Generali building in Jerusalem.jpg" (Avi1111 dr. avishai teicher, CC BY-SA 4.0),
// "Generali Building Jaffa Street Jerusalem.jpg" (Rimonah Traub, CC BY-SA 3.0),
// "Winged Lion- Generali Building, Jerusalem (4404425560).jpg" (zeevveez, CC BY 2.0), on Wikimedia Commons.

/** Metres from the ground at the prow to the top of the lion. Estimate from photographs. */
export const GENERALI_TOP_M = 24.3;

const SMOOTH: Rgb = [0.9, 0.86, 0.76];
const ROUGH: Rgb = [0.78, 0.72, 0.6];
const TRIM: Rgb = [0.91, 0.87, 0.78];
const LION: Rgb = [0.84, 0.8, 0.7];

const OUTLINE: readonly Spot[] = [[0, 0], [43.5, -18.2], [54.2, 9.1], [43.2, 16.1], [38.4, 16], [0, 10.4]];
const BOTTOM = -2, RUSTIC = 8, ROOF = 20.5, WING = 24, WING_ALONG = 38; // heights: estimates from photographs
const STOREYS = [8, 11.15, 14.3, 17.45] as const; // storey bands: estimates, not verified
const JAFFA_SPLIT: Spot = [WING_ALONG, -18.2 * WING_ALONG / 43.5];
const SIDE_SPLIT: Spot = [WING_ALONG, 10.4 + (16 - 10.4) * WING_ALONG / 38.4];

const lengthOf = (from: Spot, to: Spot): number => Math.hypot(to[0] - from[0], to[1] - from[1]);

/** Outward point from the outline winding. A positive signed area is counter-clockwise, so the outside is to the right. */
const signedArea = (ring: readonly Spot[]): number =>
  ring.reduce((sum, [along, out], i) => {
    const [nextAlong, nextOut] = ring[(i + 1) % ring.length];
    return sum + along * nextOut - nextAlong * out;
  }, 0);

const outward = (from: Spot, to: Spot, ring: readonly Spot[]): Spot => {
  const mid: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const da = to[0] - from[0], dout = to[1] - from[1], size = lengthOf(from, to) || 1;
  const turn = signedArea(ring) >= 0 ? 1 : -1;
  return [mid[0] + (turn * dout) / size, mid[1] - (turn * da) / size];
};

const wall = (skin: Skin, tint: Rgb, from: Spot, to: Spot, bottom: number, top: number, openings: readonly Opening[] = [], outer: Spot = outward(from, to, OUTLINE)): Shape =>
  ({ kind: "wall", skin, tint, from, to, outer, bottom, top, openings });

const row = (length: number, count: number, margin: number, sill: number, wide: number, tall: number, head: Opening["head"], fill: Opening["fill"], deep: number): Opening[] =>
  Array.from({ length: count }, (_, i) => ({
    at: count === 1 ? length / 2 : margin + ((length - 2 * margin) * (i + 0.5)) / count,
    sill, wide, tall, head, fill, deep, hasSill: fill === "window",
  }));

const roofFaces = (ring: readonly Spot[], up: number, tint: Rgb): Shape[] =>
  ring.slice(1, -1).map((corner, i) => ({
    kind: "face" as const, skin: "trim" as const, tint,
    corners: [[ring[0][0], up, ring[0][1]], [corner[0], up, corner[1]], [ring[i + 2][0], up, ring[i + 2][1]]] as const,
    facing: [0, 1, 0] as const,
  }));

const clipAlong = (ring: readonly Spot[], cut: number, keepHigh: boolean): Spot[] => {
  const out: Spot[] = [];
  ring.forEach((from, i) => {
    const to = ring[(i + 1) % ring.length], fromIn = keepHigh ? from[0] >= cut : from[0] <= cut, toIn = keepHigh ? to[0] >= cut : to[0] <= cut;
    if (fromIn) out.push(from);
    if (fromIn !== toIn) {
      const t = (cut - from[0]) / ((to[0] - from[0]) || 1);
      out.push([cut, from[1] + (to[1] - from[1]) * t]);
    }
  });
  return out;
};

/** A projecting storey band as a shallow closed slab: top, underside and outer face. */
const slab = (from: Spot, to: Spot, up: number): Shape[] => {
  const outer = outward(from, to, OUTLINE), mid: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const da = outer[0] - mid[0], dout = outer[1] - mid[1], size = Math.hypot(da, dout) || 1, pad = 0.14, thick = 0.16;
  const a0 = from[0] + (da / size) * pad, o0 = from[1] + (dout / size) * pad, a1 = to[0] + (da / size) * pad, o1 = to[1] + (dout / size) * pad;
  const low = up - thick, high = up;
  return [
    { kind: "face", skin: "trim", tint: TRIM, corners: [[from[0], high, from[1]], [to[0], high, to[1]], [a1, high, o1], [a0, high, o0]], facing: [0, 1, 0] },
    { kind: "face", skin: "trim", tint: TRIM, corners: [[from[0], low, from[1]], [a0, low, o0], [a1, low, o1], [to[0], low, to[1]]], facing: [0, -1, 0] },
    { kind: "face", skin: "trim", tint: TRIM, corners: [[a0, low, o0], [a1, low, o1], [a1, high, o1], [a0, high, o0]], facing: [da, 0, dout] },
  ];
};

const loggias = (length: number, count: number, sill: number): Opening[] =>
  row(length, count, 1.6, sill, Math.min(3.4, (length - 3.2) / count - 0.35), 2.35, "flat", "window", 0.72);

const jaffaOpenings = (length: number, high: boolean): Opening[] => {
  const arches = row(length, high ? 9 : 8, 2.2, 0.08, 3.15, 5.6, "round", "window", 0.28);
  return [...arches, ...STOREYS.flatMap((sill) => loggias(length, high ? 8 : 7, sill + 0.35))];
};

const sideOpenings = (length: number, high: boolean): Opening[] => {
  const windows = row(length, high ? 7 : 6, 2, 1.4, 1.35, 2.6, "flat", "window", 0.22);
  return [...windows, ...STOREYS.flatMap((sill) => loggias(length, high ? 7 : 6, sill + 0.35))];
};

const prowOpenings = (high: boolean): Opening[] => [
  { at: 5.2, sill: 0.08, wide: 6.4, tall: 5.4, head: "flat", fill: "room", deep: 0.35 },
  ...STOREYS.map((sill) => ({ at: 5.2, sill: sill + 0.4, wide: 4.6, tall: 2.4, head: "flat" as const, fill: "window" as const, deep: 0.85, hasSill: true })),
  ...(high ? [{ at: 1.5, sill: 8.5, wide: 1.1, tall: 2.2, head: "flat" as const, fill: "window" as const, deep: 0.2 }] : []),
];

const wingOpenings = (length: number, high: boolean): Opening[] => {
  const count = Math.max(1, Math.min(high ? 5 : 4, Math.floor((length - 1.2) / 1.7)));
  if (length < 2.2) return [];
  return row(length, count, 0.7, 20.35, Math.min(1.25, (length - 1.6) / count - 0.2), 2.7, "round", "window", 0.24);
};

/** Both sides of a thin plate, offset by 5 cm so the two faces do not flicker. */
const plate = (corners: readonly (readonly [number, number, number])[], facing: readonly [number, number, number]): Shape[] => {
  const size = Math.hypot(...facing) || 1, shift = 0.05;
  const back = corners.map(([along, up, out]) => [along - (facing[0] / size) * shift, up - (facing[1] / size) * shift, out - (facing[2] / size) * shift] as const);
  return [
    { kind: "face", skin: "ashlar", tint: LION, corners, facing },
    { kind: "face", skin: "ashlar", tint: LION, corners: [...back].reverse(), facing: [-facing[0], -facing[1], -facing[2]] },
  ];
};

const lion = (high: boolean): Shape[] => {
  const sides = high ? 10 : 6, base = ROOF + 0.9, bodyLow = base + 0.72, bodyHigh = base + 1.45;
  const legs: Spot[] = [[1.45, 4.72], [1.45, 5.68], [3.35, 4.72], [3.35, 5.68]];
  return [
    { kind: "box", skin: "trim", tint: TRIM, along: [0.55, 4.45], out: [3.55, 6.85], bottom: ROOF - 0.05, top: base },
    { kind: "box", skin: "ashlar", tint: LION, along: [1.25, 3.7], out: [4.62, 5.78], bottom: bodyLow, top: bodyHigh },
    { kind: "turned", skin: "ashlar", tint: LION, middle: [1.05, 5.2], sides, profile: [[0.38, base + 0.85], [0.46, base + 1.45], [0.28, base + 2.15], [0.08, GENERALI_TOP_M]] },
    { kind: "turned", skin: "ashlar", tint: LION, middle: [1.28, 5.2], sides, profile: [[0.52, base + 0.7], [0.78, base + 1.15], [0.42, base + 1.55]] },
    { kind: "box", skin: "trim", tint: TRIM, along: [0.42, 1.22], out: [4.78, 5.62], bottom: base, top: base + 0.16 },
    { kind: "box", skin: "ashlar", tint: LION, along: [0.72, 1.48], out: [5.02, 5.38], bottom: base + 0.16, top: base + 0.42 },
    ...plate([[2.15, bodyHigh - 0.2, 5.78], [3.45, bodyHigh - 0.2, 5.78], [3.55, GENERALI_TOP_M, 6.35], [2.05, GENERALI_TOP_M - 0.2, 6.2]], [0.1, 0.35, 1]),
    ...plate([[2.15, bodyHigh - 0.2, 4.62], [3.45, bodyHigh - 0.2, 4.62], [3.55, GENERALI_TOP_M, 4.05], [2.05, GENERALI_TOP_M - 0.2, 4.2]], [0.1, 0.35, -1]),
    ...plate([[3.55, base + 0.7, 5.05], [3.7, base + 0.7, 5.35], [4.15, base + 1.7, 5.35], [4.05, base + 1.7, 5.05]], [1, 0.2, 0]),
    ...legs.map((middle): Shape => ({ kind: "turned", skin: "ashlar", tint: LION, middle, sides: high ? 8 : 5, profile: [[0.15, base], [0.17, base + 0.55], [0.14, bodyLow + 0.08]] })),
  ];
};

export const buildGenerali = (detail: "low" | "high"): Shape[] => {
  const high = detail === "high", shapes: Shape[] = [];
  const jaffaFrom: Spot = [0, 0], jaffaTo: Spot = [43.5, -18.2];
  const backFrom: Spot = [43.5, -18.2], backTo: Spot = [54.2, 9.1];
  const rearFrom: Spot = [54.2, 9.1], rearTo: Spot = [43.2, 16.1];
  const jogFrom: Spot = [43.2, 16.1], jogTo: Spot = [38.4, 16];
  const sideFrom: Spot = [38.4, 16], sideTo: Spot = [0, 10.4];
  const prowFrom: Spot = [0, 10.4], prowTo: Spot = [0, 0];
  const jaffaFrontLen = lengthOf(jaffaFrom, JAFFA_SPLIT), jaffaRearLen = lengthOf(JAFFA_SPLIT, jaffaTo);
  const sideFrontLen = lengthOf(SIDE_SPLIT, sideTo), sideRearLen = lengthOf(sideFrom, SIDE_SPLIT);
  const backLen = lengthOf(backFrom, backTo), rearLen = lengthOf(rearFrom, rearTo), jogLen = lengthOf(jogFrom, jogTo);

  shapes.push(
    wall("rough", ROUGH, jaffaFrom, JAFFA_SPLIT, BOTTOM, RUSTIC, jaffaOpenings(jaffaFrontLen, high).filter((opening) => opening.sill < RUSTIC)),
    wall("ashlar", SMOOTH, jaffaFrom, JAFFA_SPLIT, RUSTIC, ROOF, jaffaOpenings(jaffaFrontLen, high).filter((opening) => opening.sill >= RUSTIC)),
    wall("rough", ROUGH, JAFFA_SPLIT, jaffaTo, BOTTOM, WING, wingOpenings(jaffaRearLen, high)),
    wall("rough", ROUGH, prowFrom, prowTo, BOTTOM, RUSTIC, prowOpenings(high).filter((opening) => opening.sill < RUSTIC)),
    wall("ashlar", SMOOTH, prowFrom, prowTo, RUSTIC, ROOF, prowOpenings(high).filter((opening) => opening.sill >= RUSTIC)),
    wall("rough", ROUGH, SIDE_SPLIT, sideTo, BOTTOM, RUSTIC, sideOpenings(sideFrontLen, high).filter((opening) => opening.sill < RUSTIC)),
    wall("ashlar", SMOOTH, SIDE_SPLIT, sideTo, RUSTIC, ROOF, sideOpenings(sideFrontLen, high).filter((opening) => opening.sill >= RUSTIC)),
    wall("rough", ROUGH, sideFrom, SIDE_SPLIT, BOTTOM, WING, wingOpenings(sideRearLen, high)),
    wall("rough", ROUGH, backFrom, backTo, BOTTOM, WING, wingOpenings(backLen, high)),
    wall("rough", ROUGH, rearFrom, rearTo, BOTTOM, WING, wingOpenings(rearLen, high)),
    wall("rough", ROUGH, jogFrom, jogTo, BOTTOM, WING, wingOpenings(jogLen, high)),
    wall("rough", ROUGH, [WING_ALONG, JAFFA_SPLIT[1]], [WING_ALONG, SIDE_SPLIT[1]], ROOF - 0.05, WING, [], [37, 0]),
    wall("rough", ROUGH, [WING_ALONG + 0.05, SIDE_SPLIT[1]], [WING_ALONG + 0.05, JAFFA_SPLIT[1]], ROOF - 0.05, WING, [], [39, 0]),
  );

  for (const [from, to] of [[jaffaFrom, JAFFA_SPLIT], [prowFrom, prowTo], [SIDE_SPLIT, sideTo]] as const) {
    for (const up of STOREYS) shapes.push(...slab(from, to, up));
    shapes.push(...slab(from, to, ROOF));
  }

  const frontRoof = clipAlong(OUTLINE, WING_ALONG, false), wingRoof = clipAlong(OUTLINE, WING_ALONG, true);
  shapes.push(...roofFaces(frontRoof, ROOF, TRIM), ...roofFaces(wingRoof, WING, ROUGH));
  shapes.push(...lion(high));
  return shapes;
};
