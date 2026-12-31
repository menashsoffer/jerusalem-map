import type { Opening, Rgb, Shape, Skin, Spot } from "./shapeList";

// The Generali Building at the corner of Jaffa Road and Queen Shlomzion Street, with the winged lion on the roof.
// Axes: (0, 0) is the northern corner of the narrow prow that faces the junction. "Out" runs along the prow
// from 0 to 10.4. "Along" runs from the prow into the building. The long Jaffa wall goes from (0, 0) to (43.5, -18.2).
// Ground is 0 at the prow and falls toward the back, so the walls start at -2 m.
//
// Sources, read on 2026-12-31:
//   Marcello Piacentini, 1935; five storeys and a six-storey rear wing; rusticated ground floor with arches,
//   smooth stone above; a projecting stone band at each storey: English Wikipedia, "Generali Building".
// Heights from photographs, as given in the task: rusticated stone to 8 m, roof at 20.5 m, lion with its base to 24.3 m,
// rear wing about 24 m. No written height was found. The rear wing is taken to start at along 38 m.
// Looked at, not copied: "Generali building in Jerusalem.jpg" (Avi1111 dr. avishai teicher, CC BY-SA 4.0),
// "Generali Building Jaffa Street Jerusalem.jpg" (Rimonah Traub, CC BY-SA 3.0),
// "Winged Lion- Generali Building, Jerusalem (4404425560).jpg" (zeevveez, CC BY 2.0), on Wikimedia Commons.

/** Metres from the ground at the prow to the top of the lion. */
export const GENERALI_TOP_M = 24.3;

const STONE: Rgb = [0.87, 0.82, 0.7];
const SMOOTH: Rgb = [0.9, 0.86, 0.76];
const ROUGH: Rgb = [0.78, 0.72, 0.6];
const TRIM: Rgb = [0.91, 0.87, 0.78];
const LION: Rgb = [0.84, 0.8, 0.7];

const OUTLINE: readonly Spot[] = [[0, 0], [43.5, -18.2], [54.2, 9.1], [43.2, 16.1], [38.4, 16], [0, 10.4]];
const BOTTOM = -2, RUSTIC = 8, ROOF = 20.5, WING = 24, WING_ALONG = 38;
const STOREYS = [8, 11.15, 14.3, 17.45] as const;

const centroid = (ring: readonly Spot[]): Spot => {
  const sum = ring.reduce(([a, o], [along, out]) => [a + along, o + out], [0, 0] as [number, number]);
  return [sum[0] / ring.length, sum[1] / ring.length];
};

const outward = (from: Spot, to: Spot, ring: readonly Spot[]): Spot => {
  const mid: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const da = to[0] - from[0], dout = to[1] - from[1], size = Math.hypot(da, dout) || 1;
  const left: Spot = [mid[0] - dout / size, mid[1] + da / size];
  const [cx, cy] = centroid(ring);
  return Math.hypot(left[0] - cx, left[1] - cy) > Math.hypot(mid[0] - cx, mid[1] - cy) ? left : [mid[0] + dout / size, mid[1] - da / size];
};

const wall = (skin: Skin, tint: Rgb, from: Spot, to: Spot, ring: readonly Spot[], bottom: number, top: number, openings: readonly Opening[] = []): Shape =>
  ({ kind: "wall", skin, tint, from, to, outer: outward(from, to, ring), bottom, top, openings });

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

const band = (from: Spot, to: Spot, ring: readonly Spot[], up: number): Shape => {
  const outer = outward(from, to, ring), mid: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const da = outer[0] - mid[0], dout = outer[1] - mid[1], size = Math.hypot(da, dout) || 1, pad = 0.12;
  const a0 = from[0] + (da / size) * pad, o0 = from[1] + (dout / size) * pad, a1 = to[0] + (da / size) * pad, o1 = to[1] + (dout / size) * pad;
  return { kind: "face", skin: "trim", tint: TRIM, corners: [[from[0], up, from[1]], [to[0], up, to[1]], [a1, up, o1], [a0, up, o0]], facing: [da, 0.15, dout] };
};

const loggias = (length: number, count: number, sill: number): Opening[] =>
  row(length, count, 1.6, sill, Math.min(3.4, (length - 3.2) / count - 0.35), 2.35, "flat", "window", 0.72);

const jaffaOpenings = (length: number, high: boolean): Opening[] => {
  const arches = row(length, high ? 9 : 8, 2.2, 0.08, 3.15, 5.6, high ? "round" : "flat", "window", 0.28);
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
  return row(length, count, 0.7, 20.35, Math.min(1.25, (length - 1.6) / count - 0.2), 2.7, high ? "round" : "flat", "window", 0.24);
};

const lion = (high: boolean): Shape[] => {
  const sides = high ? 10 : 6, base = ROOF + 0.9;
  const legs: Spot[] = [[1.45, 4.72], [1.45, 5.68], [3.35, 4.72], [3.35, 5.68]];
  return [
    { kind: "box", skin: "trim", tint: TRIM, along: [0.55, 4.45], out: [3.55, 6.85], bottom: ROOF, top: base },
    { kind: "box", skin: "ashlar", tint: LION, along: [1.25, 3.7], out: [4.62, 5.78], bottom: base, top: base + 1.15 },
    { kind: "turned", skin: "ashlar", tint: LION, middle: [1.05, 5.2], sides, profile: [[0.38, base + 0.85], [0.46, base + 1.35], [0.28, base + 1.85], [0.08, base + 2.15]] },
    { kind: "turned", skin: "ashlar", tint: LION, middle: [1.28, 5.2], sides, profile: [[0.52, base + 0.7], [0.78, base + 1.15], [0.42, base + 1.55]] },
    { kind: "box", skin: "trim", tint: TRIM, along: [0.42, 1.22], out: [4.78, 5.62], bottom: base, top: base + 0.16 },
    { kind: "box", skin: "ashlar", tint: LION, along: [0.72, 1.18], out: [5.02, 5.38], bottom: base + 0.16, top: base + 0.38 },
    { kind: "face", skin: "ashlar", tint: LION, corners: [[2.15, base + 1.05, 5.78], [3.45, base + 1.05, 5.78], [3.55, GENERALI_TOP_M - 0.15, 6.35], [2.05, GENERALI_TOP_M - 0.35, 6.2]], facing: [0.1, 0.35, 1] },
    { kind: "face", skin: "ashlar", tint: LION, corners: [[2.15, base + 1.05, 4.62], [3.45, base + 1.05, 4.62], [3.55, GENERALI_TOP_M - 0.15, 4.05], [2.05, GENERALI_TOP_M - 0.35, 4.2]], facing: [0.1, 0.35, -1] },
    { kind: "face", skin: "ashlar", tint: LION, corners: [[3.55, base + 0.7, 5.05], [3.7, base + 0.7, 5.35], [4.15, base + 1.55, 5.35], [4.05, base + 1.55, 5.05]], facing: [1, 0.2, 0] },
    ...legs.map((middle): Shape => ({ kind: "turned", skin: "ashlar", tint: LION, middle, sides: high ? 8 : 5, profile: [[0.15, base], [0.17, base + 0.55], [0.14, base + 0.95]] })),
    { kind: "turned", skin: "ashlar", tint: LION, middle: [2.2, 5.2], sides, profile: [[0.1, GENERALI_TOP_M - 0.2], [0.02, GENERALI_TOP_M]] },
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
  const jaffaLen = Math.hypot(43.5, -18.2), sideLen = Math.hypot(38.4, 5.6), backLen = Math.hypot(10.7, 27.3), rearLen = Math.hypot(11, 7);

  shapes.push(
    wall("rough", ROUGH, jaffaFrom, jaffaTo, OUTLINE, BOTTOM, RUSTIC, jaffaOpenings(jaffaLen, high).filter((opening) => opening.sill < RUSTIC)),
    wall("ashlar", SMOOTH, jaffaFrom, jaffaTo, OUTLINE, RUSTIC, ROOF, jaffaOpenings(jaffaLen, high).filter((opening) => opening.sill >= RUSTIC)),
    wall("rough", ROUGH, prowFrom, prowTo, OUTLINE, BOTTOM, RUSTIC, prowOpenings(high).filter((opening) => opening.sill < RUSTIC)),
    wall("ashlar", SMOOTH, prowFrom, prowTo, OUTLINE, RUSTIC, ROOF, prowOpenings(high).filter((opening) => opening.sill >= RUSTIC)),
    wall("rough", ROUGH, sideFrom, sideTo, OUTLINE, BOTTOM, RUSTIC, sideOpenings(sideLen, high).filter((opening) => opening.sill < RUSTIC)),
    wall("ashlar", SMOOTH, sideFrom, sideTo, OUTLINE, RUSTIC, ROOF, sideOpenings(sideLen, high).filter((opening) => opening.sill >= RUSTIC)),
    wall("rough", ROUGH, backFrom, backTo, OUTLINE, BOTTOM, WING, wingOpenings(backLen, high)),
    wall("rough", ROUGH, rearFrom, rearTo, OUTLINE, BOTTOM, WING, wingOpenings(rearLen, high)),
    wall("rough", ROUGH, jogFrom, jogTo, OUTLINE, BOTTOM, WING, wingOpenings(4.8, high)),
    wall("ashlar", STONE, [WING_ALONG, -15.9], [WING_ALONG, 16], OUTLINE, BOTTOM, WING),
  );

  for (const [from, to] of [[jaffaFrom, jaffaTo], [prowFrom, prowTo], [sideFrom, sideTo]] as const) {
    shapes.push(band(from, to, OUTLINE, RUSTIC));
    for (const up of STOREYS) shapes.push(band(from, to, OUTLINE, up));
    shapes.push(band(from, to, OUTLINE, ROOF));
  }

  const frontRoof = clipAlong(OUTLINE, WING_ALONG, false), wingRoof = clipAlong(OUTLINE, WING_ALONG, true);
  shapes.push(...roofFaces(frontRoof, ROOF, TRIM), ...roofFaces(wingRoof, WING, ROUGH));
  shapes.push(...lion(high));
  return shapes;
};
