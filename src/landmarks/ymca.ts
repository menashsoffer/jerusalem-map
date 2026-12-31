import { archedTop, type Mason, type Opening, type Rgb, type Spot, type Block } from "./mason";

/**
 * The Jerusalem International YMCA. "Along" runs south on the front, "out" runs east to King David Street.
 * The plan is the mapped outline and the tower is 152 feet high. The rest was measured in an open photo of 1933, see docs/landmarks.md.
 */
export const TOWER_M = 46.3;
const WARM: Rgb = [0.96, 0.84, 0.64], WARM_ROUGH: Rgb = [0.93, 0.8, 0.6], CREAM: Rgb = [0.87, 0.78, 0.61], PALE: Rgb = [0.86, 0.8, 0.69], ROOF: Rgb = [0.72, 0.67, 0.57], BARS: Rgb = [0.2, 0.22, 0.2], IRON: Rgb = [0.1, 0.1, 0.1];
const DEPTH = 15.7, HALF = 26.5, PARAPET = 15.8;
const FOOT = -5;

const row = (places: readonly number[], sill: number, wide: number, tall: number, rest: Partial<Opening> = {}): Opening[] => places.map((at) => ({ at, sill, wide, tall, ...rest }));
const spread = (middle: number, count: number, step: number): number[] => Array.from({ length: count }, (_, i) => middle + (i - (count - 1) / 2) * step);

function buildMain(mason: Mason, isFine: boolean): void {
  const bars = isFine ? BARS : null, back = -DEPTH;
  // Along the front, `at` is measured from the northern end of each piece.
  for (const side of [-1, 1]) {
    const [near, far] = [3.6 * side, 16.9 * side], left = Math.min(near, far), local = (at: number): number => at * side - left;
    const upper = Array.from({ length: 11 }, (_, i) => local(5.2 + i * 1.15)), lower = Array.from({ length: 6 }, (_, i) => local(5.2 + i * 2.3));
    mason.wall("rough", WARM_ROUGH, [left, 0], [left + 13.3, 0], [0, 9], FOOT, PARAPET, [
      ...row(upper, 11.9, 0.78, 1.95, { head: "round", bars, hasSill: false }), ...row(lower, 8.5, 1.05, 1.5, { bars }), ...row(lower.slice(1), 5.8, 1.05, 1.6, { bars }),
      // The shaded arcade beside the tower.
      ...row(spread(6.65, 5, 2.45), 0.35, 1.65, 4.1, { head: "round", deep: 2.4, fill: "dark" }),
    ], CREAM);
    mason.moulding("trim", CREAM, [[left + 0.4, 0], [left + 13, 0]], false, true, [[0, 11.62], [0.16, 11.68], [0.16, 11.88], [0, 11.95]]);
    const [p0, p1] = [Math.min(16.9 * side, HALF * side), Math.max(16.9 * side, HALF * side)];
    mason.wall("rough", WARM_ROUGH, [p0, 1.7], [p1, 1.7], [0, 9], FOOT, PARAPET + 0.5, [
      ...row(spread(4.8, 5, 1.1), 12, 0.76, 1.9, { head: "round", bars, hasSill: false }), ...row(spread(4.8, 3, 2.3), 8.5, 1.05, 1.5, { bars }), ...row(spread(4.8, 3, 2.3), 5.7, 1.05, 1.8, { bars }),
    ], CREAM);
    // Broad piers stand out at the corners of the end pavilions.
    for (const [from, to] of [[p0, p0 + 1.5], [p1 - 1.5, p1]]) mason.box("rough", WARM_ROUGH, from, to, 1.7, 1.98, FOOT, PARAPET + 0.5);
    mason.wall("rough", WARM_ROUGH, [16.9 * side, 0], [16.9 * side, 1.7], [0, 1], FOOT, PARAPET + 0.5);
    mason.wall("rough", WARM_ROUGH, [HALF * side, back], [HALF * side, 1.7], [60 * side, -5], FOOT, PARAPET + 0.5, [
      ...row(spread(8.7, 4, 3.4), 12, 0.9, 1.9, { head: "round", bars }), ...row(spread(8.7, 4, 3.4), 8.5, 1.05, 1.5, { bars }), ...row(spread(8.7, 4, 3.4), 5.4, 1.05, 1.5, { bars }),
    ], CREAM);
    mason.moulding("trim", CREAM, [[p0, back], [p0, 1.98], [p1, 1.98], [p1, back]], false, true, [[0, PARAPET + 0.2], [0.12, PARAPET + 0.28], [0.12, PARAPET + 0.55], [-0.4, PARAPET + 0.55], [-0.4, PARAPET - 0.3]]);
    mason.floor("trim", ROOF, [[p0, back], [p1, back], [p1, 1.7], [p0, 1.7]], PARAPET - 0.3);
    mason.moulding("trim", CREAM, [[left, 0], [left + 13.3, 0]], false, true, [[0, PARAPET - 0.3], [0.1, PARAPET - 0.22], [0.1, PARAPET], [-0.4, PARAPET], [-0.4, PARAPET - 0.7]]);
    buildArcade(mason, side);
  }
  const rear = spread(HALF, 15, 3.4);
  mason.wall("rough", WARM_ROUGH, [-HALF, back], [HALF, back], [0, -60], FOOT, PARAPET, [
    ...row(rear, 12, 1, 1.8, { head: "round", bars }), ...row(rear, 8.5, 1.1, 1.5, { bars }), ...row(rear, 5.2, 1.1, 1.5, { bars }), ...row(rear, 1.6, 1.2, 1.9, { bars }),
  ], CREAM);
  mason.floor("trim", ROOF, [[-17, back], [17, back], [17, 0], [-17, 0]], PARAPET - 0.7);
  for (const [from, to] of [[-15, -10], [12, 17], [19, 24]]) mason.box("ashlar", WARM, from, to, -11, -6, PARAPET - 0.7, PARAPET + 1.9);
}

/** The low wing with open arches that joins the main house to a hall, and the gate house in it. */
function buildArcade(mason: Mason, side: number): void {
  const out = 5.2, top = 6.1, [g0, g1] = [13.4 * side, 18.6 * side].sort((a, b) => a - b), [w0, w1] = [18.6 * side, 32.4 * side].sort((a, b) => a - b);
  mason.wall("rough", WARM_ROUGH, [g0, out + 0.9], [g1, out + 0.9], [0, 60], FOOT, top + 0.6, [{ at: 2.6, sill: 0.2, wide: 1.9, tall: 4.1, head: "round", deep: 1.2, fill: "dark", surround: 0.4 }], CREAM);
  for (const end of [g0, g1]) mason.wall("rough", WARM_ROUGH, [end, 0], [end, out + 0.9], [end + (end === g0 ? -9 : 9), 2], FOOT, top + 0.6, [{ at: 3, sill: 0.2, wide: 1.9, tall: 4, head: "round", deep: 1.2, fill: "dark" }], CREAM);
  mason.floor("trim", ROOF, [[g0, 0], [g1, 0], [g1, out + 0.9], [g0, out + 0.9]], top + 0.2);
  const arches = spread(6.9, 5, 2.5);
  mason.wall("rough", WARM_ROUGH, [w0, out], [w1, out], [0, 60], FOOT, top, row(arches, 0.9, 1.75, 3.7, { head: "round", deep: 2.6, fill: "dark" }), CREAM);
  // Pairs of slim columns carry the arches.
  for (let i = 0; i <= arches.length; i++) {
    const at = w0 + arches[0] - 1.25 + i * 2.5;
    for (const shift of [-0.2, 0.2]) mason.turned("trim", PALE, [at + shift, out + 0.12], [[0.17, 0.9], [0.13, 1.1], [0.12, 3.2], [0.21, 3.55], [0.21, 3.65]], 8);
  }
  mason.floor("trim", ROOF, [[w0, 0], [w1, 0], [w1, out], [w0, out]], top - 0.4);
  mason.moulding("trim", CREAM, [[w0, out], [w1, out]], false, true, [[0, top - 0.25], [0.12, top - 0.18], [0.12, top + 0.02], [-0.35, top + 0.02], [-0.35, top - 0.4]]);
}

function buildTower(mason: Mason, isFine: boolean): void {
  const front = 6.8, middle: Spot = [0, front - 3.8], bars = isFine ? BARS : null;
  const half = (up: number): number => 3.78 - (up / 36) * 0.32;
  const square = (up: number, grow = 0): Spot[] => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => [middle[0] + a * (half(up) + grow), middle[1] + b * (half(up) + grow)]);
  const gallery = 35.8, steps = [FOOT, 12, 24, gallery];
  // The four sides, a little narrower on every step upwards.
  for (let i = 0; i + 1 < steps.length; i++) {
    const ring = square((steps[i] + steps[i + 1]) / 2);
    ring.forEach((a, at) => {
      const b = ring[(at + 1) % 4], wide = half((steps[i] + steps[i + 1]) / 2), isFront = at === 2;
      const openings: Opening[] = [
        ...row(isFront ? [wide - 0.42, wide + 0.42] : [wide], 12.25, 0.62, 1.8, { head: "round", bars }), ...row([wide], 9.6, 0.7, 1.3, { bars }), ...row(isFront ? spread(wide, 3, 0.45) : [], 6.4, 0.24, 1.5, { hasSill: false }),
        ...row(spread(wide, 3, 0.92), 29.3, 0.68, 2, { head: "round", fill: "dark", deep: 0.7, hasSill: false }), ...row([wide], 33, 0.24, 0.9, { fill: "dark", hasSill: false }),
        ...(isFront ? [] : row([wide], 18, 0.3, 1.2, { fill: "dark", hasSill: false })),
      ].filter(({ sill, tall }) => sill > steps[i] && sill + tall < steps[i + 1]);
      if (isFront && i === 0) openings.push({ at: wide, sill: 0.2, wide: 1.9, tall: 3.9, head: "round", deep: 0.9, fill: "wood", surround: 0.62 });
      const outer: Spot = [middle[0] + ((a[0] + b[0]) / 2 - middle[0]) * 4, middle[1] + ((a[1] + b[1]) / 2 - middle[1]) * 4];
      mason.wall("rough", WARM_ROUGH, a, b, outer, steps[i], steps[i + 1], openings, CREAM);
    });
    // The ledge that each narrowing leaves. The gallery has a floor of its own.
    if (i + 2 < steps.length) mason.floor("rough", WARM_ROUGH, ring, steps[i + 1]);
  }
  // Piers at the corners rise past the gallery and end in small domes.
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    for (let i = 0; i + 1 < steps.length; i++) {
      const reach = half((steps[i] + steps[i + 1]) / 2) + 0.2, x = middle[0] + a * reach, y = middle[1] + b * reach;
      mason.box("rough", WARM_ROUGH, Math.min(x, x - a * 1.45), Math.max(x, x - a * 1.45), Math.min(y, y - b * 1.45), Math.max(y, y - b * 1.45), steps[i], steps[i + 1]);
    }
    const spot: Spot = [middle[0] + a * (half(gallery) - 0.5), middle[1] + b * (half(gallery) - 0.5)];
    mason.turned("ashlar", WARM, spot, [[0.86, gallery - 0.4], [0.86, gallery + 2.7], [0.96, gallery + 2.8], [0.96, gallery + 3]], 8, false, Math.PI / 8);
    mason.dome("ashlar", PALE, spot, gallery + 3, 0.82, 0.95);
    if (isFine) for (let i = 0; i < 4; i++) mason.turned("trim", CREAM, [spot[0] + Math.cos(Math.PI / 4 + i * Math.PI / 2) * 0.9, spot[1] + Math.sin(Math.PI / 4 + i * Math.PI / 2) * 0.9], [[0.09, gallery + 0.2], [0.09, gallery + 2.6]], 5);
  }
  mason.floor("trim", ROOF, square(gallery), gallery);
  mason.moulding("trim", CREAM, square(gallery), true, false, [[0, gallery - 0.9], [0.16, gallery - 0.8], [0.16, gallery - 0.3], [0.26, gallery - 0.2], [0.26, gallery + 0.1], [0, gallery + 0.15], [0, gallery + 0.9], [-0.2, gallery + 0.9], [-0.2, gallery]]);
  // The belfry: a square room with twin arches, then eight sides, then the dome.
  const room = 2.35, ring: Spot[] = [[-room, -room], [room, -room], [room, room], [-room, room]].map(([a, b]): Spot => [middle[0] + a, middle[1] + b]);
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % 4], outer: Spot = [middle[0] + ((a[0] + b[0]) / 2 - middle[0]) * 5, middle[1] + ((a[1] + b[1]) / 2 - middle[1]) * 5];
    mason.wall("ashlar", WARM, a, b, outer, gallery, gallery + 3.4, row([room - 0.55, room + 0.55], gallery + 0.5, 0.8, 2.1, { head: "round", fill: "dark", deep: 0.5, hasSill: false }), CREAM);
  });
  const eave = TOWER_M - 3.9;
  mason.turned("ashlar", WARM, middle, [[2.75, gallery + 2.6], [2.75, eave - 0.3], [2.92, eave - 0.15], [2.92, eave + 0.05], [2.6, eave + 0.1]], 8, false, Math.PI / 8);
  mason.dome("ashlar", PALE, middle, eave + 0.05, 2.62, TOWER_M - eave - 0.05);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2, spot: Spot = [middle[0] + Math.cos(angle) * 2.36, middle[1] + Math.sin(angle) * 2.36];
    mason.turned("metal", IRON, spot, [[0.24, eave + 0.75], [0.3, eave + 1.1], [0.24, eave + 1.45]], 6);
  }
  // On the front: a small balcony under the triple window, and the six-winged seraph.
  const face = middle[1] + half(26) + 0.02;
  mason.box("trim", CREAM, -1.7, 1.7, face, face + 0.85, 28.5, 28.8);
  mason.box("trim", CREAM, -1.7, 1.7, face + 0.7, face + 0.85, 28.8, 29.7);
  for (const at of [-1.2, 0, 1.2]) mason.box("trim", CREAM, at - 0.14, at + 0.14, face, face + 0.55, 27.9, 28.5);
  const feather: readonly (readonly [number, number, number])[] = [[0.62, 20.1, 22], [0.8, 21.4, 23.6], [0.86, 23, 25.2]];
  for (const side of [-1, 1]) for (const [wide, low, high] of feather) mason.box("trim", PALE, Math.min(0.12 * side, wide * side), Math.max(0.12 * side, wide * side), face, face + 0.12 + wide * 0.08, low + 0.15, high - 0.1);
  mason.box("trim", PALE, -0.3, 0.3, face, face + 0.3, 20.3, 24.2);
  mason.turned("trim", PALE, [0, face + 0.12], [[0.02, 24.2], [0.3, 24.45], [0.3, 24.8], [0.02, 25.05]], 8);
}

/** A hall: a block with rounded gables on all four sides around a low drum with twelve windows, under a dome. */
function buildHall(mason: Mason, side: 1 | -1, isFine: boolean, steps: number): void {
  const [near, far] = side > 0 ? [32.4, 49.7] : [-32.7, -49], b0 = side > 0 ? 6.5 : 3.6, b1 = side > 0 ? 28.7 : 25.5, a0 = Math.min(near, far), a1 = Math.max(near, far);
  const middle: Spot = [(a0 + a1) / 2, (b0 + b1) / 2], eaves = 8.8, rise = 1.95, half = 5.6, bars = isFine ? BARS : null, wide = a1 - a0, deep = b1 - b0;
  const triple = (at: number, count: number, sill: number, tall: number): Opening[] => row(spread(at, count, 0.98), sill, 0.72, tall, { head: "round", bars, hasSill: false });
  const pairs = (length: number): Opening[] => [2.9, length - 2.9].flatMap((at) => row([at - 0.5, at + 0.5], 5.2, 0.7, 1.8, { head: "round", bars }));
  const gables: readonly (readonly [Spot, Spot, Spot])[] = [
    [[a0, b1], [a1, b1], [middle[0], b1 + 20]], [[a0, b0], [a1, b0], [middle[0], b0 - 20]], [[a0, b0], [a0, b1], [a0 - 20, middle[1]]], [[a1, b0], [a1, b1], [a1 + 20, middle[1]]],
  ];
  gables.forEach(([from, to, outer], i) => {
    const length = i < 2 ? wide : deep, hasPorch = side < 0 && i === 0, isWest = i === 1;
    mason.wall("rough", WARM_ROUGH, from, to, outer, FOOT - 1, archedTop(length, eaves, length / 2, half, rise, steps), hasPorch ? [] : [
      ...triple(length / 2, 7, isWest ? 6.6 : 5, 2.1), ...(i < 2 ? [] : pairs(length)), ...(isWest ? [] : row(spread(length / 2, 3, 4), 0.3, 1.2, 1.3, { bars })),
    ], CREAM);
    // A raised band follows the arch, and a ledge marks the floor of the hall.
    const [ua, ub] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length], towards: Spot = [Math.sign(outer[0] - middle[0]) * Number(i > 1), Math.sign(outer[1] - middle[1]) * Number(i < 2)];
    if (!isWest) mason.wall("trim", CREAM, [from[0] + towards[0] * 0.12, from[1] + towards[1] * 0.12], [to[0] + towards[0] * 0.12, to[1] + towards[1] * 0.12], outer, 2.1, 2.35);
    mason.vault("ashlar", PALE, [middle[0], middle[1]], [from[0] + ua * (length / 2) + towards[0] * 0.25, from[1] + ub * (length / 2) + towards[1] * 0.25], half + 0.12, eaves, rise + 0.05);
  });
  mason.floor("trim", PALE, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]], eaves);
  const drum = wide / 2 - 0.75, base = 11.5, radius = drum - 0.5;
  mason.turned("ashlar", WARM, middle, [[drum / Math.cos(Math.PI / 8), eaves], [drum / Math.cos(Math.PI / 8), base - 0.25], [drum / Math.cos(Math.PI / 8) + 0.15, base - 0.2], [drum / Math.cos(Math.PI / 8) + 0.15, base], [radius - 0.6, base + 0.05]], 8, false, Math.PI / 8);
  mason.dome("ashlar", PALE, middle, base, radius, 16.1 - base);
  // Twelve windows look out of the foot of the dome, each under its own small vault.
  for (let i = 0; i < 12; i++) {
    const angle = ((i + 0.5) / 12) * Math.PI * 2, out: Spot = [Math.cos(angle), Math.sin(angle)], cross: Spot = [-out[1], out[0]], reach = radius + 0.05, spot = (r: number, shift: number): Spot => [middle[0] + out[0] * r + cross[0] * shift, middle[1] + out[1] * r + cross[1] * shift];
    mason.wall("trim", PALE, spot(reach, -0.62), spot(reach, 0.62), spot(reach + 5, 0), base, archedTop(1.24, base + 0.85, 0.62, 0.6, 0.55, Math.max(4, steps / 2)), [{ at: 0.62, sill: base + 0.18, wide: 0.62, tall: 1, head: "round", deep: 0.15, hasSill: false }], PALE);
    mason.vault("trim", PALE, spot(reach - 2.6, 0), spot(reach, 0), 0.62, base + 0.85, 0.55);
    for (const shift of [-0.62, 0.62]) mason.wall("trim", PALE, spot(reach - 2, shift), spot(reach, shift), spot(reach - 1, shift * 5), base, base + 0.86);
  }
  if (side < 0) buildPorch(mason, middle[0], b1, isFine);
}

/** The many-sided porch and the small domed turret on the street side of the concert hall. */
function buildPorch(mason: Mason, middle: number, wall: number, isFine: boolean): void {
  const ring: Spot[] = [[-4.9, 0], [-4.9, 1.9], [-2.4, 4.4], [2.4, 4.4], [4.9, 1.9], [4.9, 0]].map(([a, b]): Spot => [middle + a, wall + b]);
  for (let i = 0; i + 1 < ring.length; i++) {
    const [a, b] = [ring[i], ring[i + 1]], length = Math.hypot(b[0] - a[0], b[1] - a[1]), outer: Spot = [middle + ((a[0] + b[0]) / 2 - middle) * 6, wall + ((a[1] + b[1]) / 2 - wall) * 6];
    mason.wall("ashlar", WARM, a, b, outer, FOOT - 1, 5.5, length < 2.5 ? [] : [{ at: length / 2, sill: 1.6, wide: 0.85, tall: 2.5, head: "round", surround: 0.22, bars: isFine ? BARS : null }, { at: length / 2, sill: -1.6, wide: 0.9, tall: 1.5, bars: isFine ? BARS : null }], CREAM);
    mason.face("trim", PALE, [[a[0], 5.6, a[1]], [b[0], 5.6, b[1]], [middle, 7.6, wall]], [(a[0] + b[0]) / 2 - middle, 4, (a[1] + b[1]) / 2 - wall]);
  }
  mason.moulding("trim", CREAM, ring, false, true, [[0, 5.2], [0.22, 5.35], [0.3, 5.6], [0, 5.65]]);
  const turret: Spot = [middle + 7, wall + 0.9];
  mason.turned("ashlar", WARM, turret, [[2.35, FOOT - 1], [2.35, 1.7], [2.45, 1.75], [2.45, 1.95], [2.3, 2]], 10, false);
  mason.dome("ashlar", PALE, turret, 1.95, 2.3, 1.75);
}

/** The old low blocks behind the halls, from the mapped outline, and the terrace in front of the entrance. */
function buildRest(mason: Mason, groundAt: (along: number, out: number) => number, isFine: boolean): void {
  const bars = isFine ? BARS : null;
  const block = (ring: readonly Spot[], top: number): void => {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], length = Math.hypot(b[0] - a[0], b[1] - a[1]), middle: Spot = [ring.reduce((sum, spot) => sum + spot[0], 0) / ring.length, ring.reduce((sum, spot) => sum + spot[1], 0) / ring.length];
      const outer: Spot = [middle[0] + ((a[0] + b[0]) / 2 - middle[0]) * 8, middle[1] + ((a[1] + b[1]) / 2 - middle[1]) * 8], places = spread(length / 2, Math.max(1, Math.floor((length - 2) / 3.4)), 3.4);
      mason.wall("rough", WARM_ROUGH, a, b, outer, FOOT, top, [...row(places, 1.3, 1.1, 1.7, { bars }), ...(top > 6.5 ? row(places, 4.7, 1.1, 1.7, { bars }) : [])], CREAM);
    });
    mason.floor("trim", ROOF, ring, top - 0.5);
    mason.moulding("trim", CREAM, ring, true, false, [[0, top - 0.2], [0.1, top - 0.12], [0.1, top + 0.02], [-0.3, top + 0.02], [-0.3, top - 0.5]]);
  };
  block([[21, -28.2], [49.6, -28.2], [49.6, -15.7], [21, -15.7]], 7.4);
  block([[32.4, -15.7], [49.7, -15.7], [49.7, 6.5], [32.4, 6.5]], 6.4);
  block([[-28.6, -27.9], [-14.3, -27.9], [-14.3, -15.7], [-28.6, -15.7]], 7.4);
  block([[-49, -5.1], [-32.6, -5.1], [-32.6, 3.6], [-49, 3.6]], 6.4);
  // Steps lead up from the forecourt to the door.
  const lawn = groundAt(0, 15), rises = Math.max(2, Math.round((0.15 - lawn) / 0.16));
  mason.box("trim", CREAM, -13.4, 13.4, 0, 9.4, FOOT, 0.12);
  for (let i = 1; i < rises; i++) mason.box("trim", CREAM, -4.2, 4.2, 9.4 + (i - 1) * 0.36, 9.4 + i * 0.36, FOOT, 0.12 - i * 0.16);
  for (const side of [-1, 1]) {
    mason.box("trim", CREAM, Math.min(4.2 * side, 13.4 * side), Math.max(4.2 * side, 13.4 * side), 9.1, 9.4, 0, 0.9);
    mason.turned("metal", IRON, [4.6 * side, 9.6], [[0.09, 0], [0.06, 3.4], [0.22, 3.5], [0.26, 4], [0.04, 4.3]], 6);
  }
}

export function buildYmca(mason: Mason, groundAt: (along: number, out: number) => number, isFine: boolean, steps: number): void {
  buildMain(mason, isFine);
  buildTower(mason, isFine);
  buildHall(mason, 1, isFine, steps);
  buildHall(mason, -1, isFine, steps);
  buildRest(mason, groundAt, isFine);
}

/** The ground that the building takes up: from and to along, from and to out. Nobody walks here. */
export const YMCA_SOLID: readonly Block[] = [
  [-26.5, 26.5, -DEPTH, 2], [-4.1, 4.1, 0, 7],
  // The terrace before the door and the steps up to it.
  [-13.4, 13.4, 0, 9.4], [-4.2, 4.2, 9.4, 12],
  ...[-1, 1].flatMap((side): Block[] => [[Math.min(13.4 * side, 18.6 * side), Math.max(13.4 * side, 18.6 * side), 0, 6.1], [Math.min(18.6 * side, 32.4 * side), Math.max(18.6 * side, 32.4 * side), 0, 5.2]]),
  // The halls, the porch and turret of the concert hall, and the low blocks behind.
  [32.4, 49.7, -DEPTH, 28.7], [-49, -32.6, -5.1, 25.5], [-45.8, -35.9, 25.5, 30], [-36.2, -31.5, 24, 28.8], [21, 49.6, -28.2, -DEPTH], [-28.6, -14.3, -27.9, -DEPTH],
];

/** Twelve cypresses stand before the entrance, two rows of six. */
export const YMCA_CYPRESSES: readonly Spot[] = [-1, 1].flatMap((side) => Array.from({ length: 6 }, (_, i): Spot => [side * 6.6, 12.5 + i * 4.3]));
