import type { Block, Mason, Opening, Rgb, Spot } from "./mason";
import { bandAround, manySided, rectangle, sidesOf, wallsAround } from "./shapes";

/**
 * Holy Trinity Cathedral in the Russian Compound. "Along" runs from the western front to the main apse, "out" runs south.
 * The plan is the mapped outline, with the two side apses added from photos. Heights were measured in open photos, see docs/landmarks.md.
 */
const WHITE: Rgb = [0.94, 0.88, 0.76], CREAM: Rgb = [0.93, 0.88, 0.77], LEAD: Rgb = [0.2, 0.19, 0.19], GOLD: Rgb = [0.72, 0.46, 0.1], BARS: Rgb = [0.75, 0.74, 0.7];

/** The block under the domes, its middle, and half its size. */
const CROSSING = { from: 20.8, to: 38.4, middle: 29.6, half: 10.7 };
const NAVE_TOP = 11.5, CROSSING_TOP = 12.8, APSE_TOP = 9.4;
export const TRINITY_TOP = 27.3;

export const TOWERS: readonly Block[] = [[0, 10.4, 4.2, 12.9], [0, 10.4, -12.9, -4.2]];
const CHANCEL: Block = [CROSSING.to, 42.5, -8.8, 8.8];
/** The line around half a many-sided apse that stands on a wall. `sign` is the side of the wall it stands on. */
const sideApse = (sign: number): Spot[] => [[-4.3, 0], [-4.3, 1.5], [-2.3, 3.9], [2.3, 3.9], [4.3, 1.5], [4.3, 0]].map(([a, b]) => [CROSSING.middle + a, (CROSSING.half + b) * sign]);
const MAIN_APSE: readonly Spot[] = [[42.5, -5], [44, -5], [46.7, -2.2], [46.7, 2.2], [44, 5], [42.5, 5]];

/** The ground that the church takes up beyond its mapped outline: from and to along, from and to out. */
export const TRINITY_SOLID: readonly Block[] = [
  ...TOWERS, [1.4, CROSSING.to, -CROSSING.half, CROSSING.half], CHANCEL, [42.5, 46.7, -5, 5], [CROSSING.middle - 4.3, CROSSING.middle + 4.3, -14.6, 14.6],
];

function lantern(mason: Mason, middle: Spot, wide: number, from: number, dome: number, to: number, isFine: boolean): void {
  const ring = manySided(middle, wide), eaves = dome - wide * 0.36;
  wallsAround(mason, "trim", CREAM, ring, from - 0.4, eaves, ({ length }) => [{ at: length / 2, sill: from + 0.35, wide: length * 0.56, tall: eaves - from - 0.6, head: isFine ? "round" : "flat", deep: 0.1, fill: "dark", hasSill: false }], CREAM);
  mason.turned("metal", LEAD, middle, [[wide * 0.58, eaves - 0.04], [wide * 0.5, eaves + (dome - eaves) * 0.45], [wide * 0.28, eaves + (dome - eaves) * 0.85], [0, dome]], 8);
  // A golden foot and ball, and the cross.
  const ball = wide * 0.13, foot = dome + (to - dome) * 0.28;
  mason.turned("metal", GOLD, middle, [[ball * 1.1, dome - 0.15], [ball * 0.45, foot - ball], [ball, foot], [ball * 0.6, foot + ball * 0.9], [0, foot + ball * 1.1]], 6);
  const thick = Math.max(0.05, wide * 0.035), arm = (to - foot) * 0.27, up = foot + (to - foot) * 0.66;
  mason.box("metal", GOLD, middle[0] - thick, middle[0] + thick, middle[1] - thick, middle[1] + thick, foot, to);
  mason.box("metal", GOLD, middle[0] - thick, middle[0] + thick, middle[1] - arm, middle[1] + arm, up - thick, up + thick);
}

/** An eight-sided drum under a leaden dome: windows on every other side, blind arches between, and a low gable over each. */
function drum(mason: Mason, middle: Spot, wide: number, [base, sill, eaves, dome, light, top]: readonly number[], isFine: boolean): void {
  const ring = manySided(middle, wide), gable = wide * 0.075;
  mason.turned("trim", CREAM, middle, [[wide * 0.56, base], [wide * 0.56, sill - 0.5], [wide * 0.52, sill]], isFine ? 24 : 12);
  for (const { from, to, outer, length, index } of sidesOf(ring)) {
    const opening: Opening = { at: length / 2, sill: sill + 0.35, wide: length * 0.4, tall: eaves - sill - 0.7, head: "round", fill: index % 2 ? "window" : "stone", deep: 0.22, bars: isFine && index % 2 ? BARS : null, hasSill: false, surround: length * 0.07 };
    mason.wall("ashlar", WHITE, from, to, outer, sill - 0.4, [[0, eaves], [length / 2, eaves + gable], [length, eaves]], [opening], CREAM);
    // The edge of the gable, as two sloping slabs that stand out a little.
    const [nx, ny] = [((from[1] - to[1]) / length), ((to[0] - from[0]) / length)], sign = nx * (outer[0] - from[0]) + ny * (outer[1] - from[1]) > 0 ? 1 : -1, reach = 0.22 * sign;
    const at = (share: number, up: number, away: number): [number, number, number] => [from[0] + (to[0] - from[0]) * share + nx * away, up, from[1] + (to[1] - from[1]) * share + ny * away];
    for (const [a, b, low, high] of [[0, 0.5, eaves, eaves + gable], [1, 0.5, eaves, eaves + gable]]) {
      mason.face("trim", CREAM, [at(a, low - 0.28, reach), at(b, high - 0.28, reach), at(b, high + 0.06, reach), at(a, low + 0.06, reach)], [nx * sign, 0, ny * sign]);
      mason.face("trim", CREAM, [at(a, low + 0.06, reach), at(b, high + 0.06, reach), at(b, high + 0.06, -reach * 2), at(a, low + 0.06, -reach * 2)], [0, 1, 0]);
      mason.face("trim", CREAM, [at(a, low - 0.28, reach), at(b, high - 0.28, reach), at(b, high - 0.28, 0), at(a, low - 0.28, 0)], [0, -1, 0]);
    }
  }
  // Slender half columns at the corners.
  if (isFine) for (const corner of ring) mason.turned("trim", CREAM, corner, [[wide * 0.022, sill], [wide * 0.022, eaves - 0.4], [wide * 0.034, eaves - 0.15]], 6);
  mason.floor("metal", LEAD, ring, eaves);
  const steps = isFine ? 6 : 4, radius = wide * 0.475;
  mason.turned("metal", LEAD, middle, Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const angle = (i / steps) * Math.PI * 0.44;
    return [Math.cos(angle) * radius, eaves + (Math.sin(angle) / Math.sin(Math.PI * 0.44)) * (dome - eaves)];
  }), isFine ? 24 : 16);
  lantern(mason, middle, wide * 0.2, dome, light, top, isFine);
}

function bellTower(mason: Mason, block: Block, ground: number, isFine: boolean): void {
  const ring = rectangle(block), middle: Spot = [(block[0] + block[1]) / 2, (block[2] + block[3]) / 2];
  wallsAround(mason, "ashlar", WHITE, ring, ground, NAVE_TOP, ({ length }) => [
    { at: length / 2, sill: 5.2, wide: 0.9, tall: 2.6, head: "round", bars: isFine ? BARS : null, surround: 0.16 }, { at: length / 2, sill: 1.4, wide: 0.7, tall: 1.4, head: "round" },
  ], CREAM);
  cornice(mason, ring, NAVE_TOP);
  mason.floor("trim", CREAM, ring, NAVE_TOP);
  // A sloping foot leads from the square to the eight sides of the belfry.
  const wide = 5.8, belfry = manySided(middle, wide);
  mason.turned("trim", CREAM, middle, [[wide * 0.6, NAVE_TOP], [wide * 0.6, 12.4], [wide * 0.54, 12.8]], 8, false, Math.PI / 8);
  wallsAround(mason, "ashlar", WHITE, belfry, 12.4, 17, ({ length }) => [{ at: length / 2, sill: 13.5, wide: 1.15, tall: 2.5, deep: 0.35, fill: "dark", bars: isFine ? [0.45, 0.42, 0.36] : null, hasSill: true, surround: 0.18 }], CREAM);
  bandAround(mason, "trim", CREAM, belfry, [[0, 16.35], [0.12, 16.45], [0.16, 16.75], [0.36, 16.95], [0.36, 17.2], [0, 17.3]]);
  mason.turned("metal", LEAD, middle, [[wide * 0.52, 17.25], [wide * 0.48, 17.8], [wide * 0.38, 18.4], [wide * 0.22, 18.75], [wide * 0.12, 18.85]], isFine ? 16 : 8);
  lantern(mason, middle, 1.4, 18.8, 20.8, 23.2, isFine);
}

/** The top of a wall: a row of small arches, drawn as teeth, and a moulding above them. */
function cornice(mason: Mason, ring: readonly Spot[], top: number, isClosed = true): void {
  bandAround(mason, "trim", CREAM, ring, [[0, top - 0.75], [0.12, top - 0.7], [0.16, top - 0.45], [0.34, top - 0.28], [0.34, top - 0.05], [0, top + 0.05]], isClosed);
}

function corbels(mason: Mason, a: Spot, b: Spot, out: number, top: number, step: number): void {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.floor(length / step), [ua, ub] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  for (let i = 0; i < count; i++) {
    const at = (i + 0.5) * (length / count), x = a[0] + ua * at, y = a[1] + ub * at, half = step * 0.24;
    const [dx, dy] = [Math.abs(ua) * half, Math.abs(ub) * half], away = 0.13 * out;
    mason.box("trim", CREAM, x - (dx || 0), x + (dx || 0.13), Math.min(y - dy, y + away), Math.max(y + dy, y + away), top - 0.42, top);
  }
}

export function buildHolyTrinity(mason: Mason, groundAt: (along: number, out: number) => number, isFine: boolean): void {
  const lowest = (block: Block): number => Math.min(...rectangle(block).map(([a, b]) => groundAt(a, b))) - 1;
  for (const tower of TOWERS) bellTower(mason, tower, lowest(tower), isFine);

  // The western front between the towers. Its door is an estimate.
  const front = Math.min(groundAt(0, 0), groundAt(0, 4)) - 1;
  mason.wall("ashlar", WHITE, [1.4, -4.2], [1.4, 4.2], [-9, 0], front, NAVE_TOP + 0.9, [
    { at: 4.2, sill: 0.5, wide: 2.4, tall: 4.4, head: "round", deep: 0.6, fill: "wood", surround: 0.4 },
    { at: 4.2, sill: 6.2, wide: 2.2, tall: 3.2, head: "round", bars: isFine ? BARS : null, surround: 0.3 },
    ...[1.4, 7].map((at) => ({ at, sill: 6.2, wide: 0.9, tall: 2.6, head: "round" as const, bars: isFine ? BARS : null, surround: 0.16 })),
  ], CREAM);
  for (let step = 0; step < 4; step++) mason.box("trim", CREAM, -1.8 + step * 0.6, 1.5, -4.1, 4.1, front, 0.5 - (3 - step) * 0.16);

  const nave: Block = [1.4, CROSSING.from, -CROSSING.half, CROSSING.half], ground = lowest([10.4, CROSSING.to, -CROSSING.half, CROSSING.half]);
  for (const sign of [-1, 1]) {
    const wall = CROSSING.half * sign, bays = [12, 15.6, 19.2];
    mason.wall("ashlar", WHITE, [10.4, wall], [CROSSING.from, wall], [15, wall * 2], ground, NAVE_TOP, bays.flatMap((bay): Opening[] => [
      ...[-0.62, 0.62].map((shift) => ({ at: bay - 10.4 + shift, sill: 5.4, wide: 0.86, tall: 2.7, head: "round" as const, bars: isFine ? BARS : null, surround: 0.12 })),
      { at: bay - 10.4, sill: 1.5, wide: 0.75, tall: 1.6, head: "flat", bars: isFine ? BARS : null },
    ]), CREAM);
    for (const at of [13.8, 17.4]) mason.box("trim", CREAM, at - 0.35, at + 0.35, Math.min(wall, wall + 0.14 * sign), Math.max(wall, wall + 0.14 * sign), ground, NAVE_TOP - 0.75);
    if (isFine) for (const [a, b] of [[10.5, 13.4], [14.2, 17], [17.8, 20.7]]) corbels(mason, [a, wall], [b, wall], sign, NAVE_TOP - 0.75, 0.45);
    mason.moulding("trim", CREAM, [[10.4, wall], [CROSSING.from, wall]], false, sign > 0, [[0, NAVE_TOP - 0.75], [0.12, NAVE_TOP - 0.7], [0.16, NAVE_TOP - 0.45], [0.34, NAVE_TOP - 0.28], [0.34, NAVE_TOP - 0.05], [0, NAVE_TOP + 0.05]]);
  }
  mason.floor("trim", [0.8, 0.76, 0.68], rectangle(nave), NAVE_TOP - 0.05);
  // The higher roof over the middle of the nave ends at the wall of the front.
  mason.wall("ashlar", WHITE, [1.4, -4.2], [1.4, 4.2], [9, 0], NAVE_TOP - 0.05, NAVE_TOP + 0.9);
  mason.floor("trim", CREAM, [[1.35, -4.2], [1.45, -4.2], [1.45, 4.2], [1.35, 4.2]], NAVE_TOP + 0.9);

  const crossing = rectangle([CROSSING.from, CROSSING.to, -CROSSING.half, CROSSING.half]);
  wallsAround(mason, "ashlar", WHITE, crossing, ground, CROSSING_TOP, ({ from, to, length }) => {
    if (Math.abs(from[1] - to[1]) > 1) return [];
    // One tall window on each side of the apse.
    return [2.2, length - 2.2].map((at) => ({ at, sill: 5.2, wide: 1.1, tall: 2.9, head: "round" as const, bars: isFine ? BARS : null, surround: 0.16 }));
  }, CREAM);
  bandAround(mason, "trim", CREAM, crossing, [[0, 10.9], [0.12, 11], [0.18, 11.3], [0.42, 11.55], [0.42, 11.85], [0, 11.95]]);
  bandAround(mason, "trim", CREAM, crossing, [[0, CROSSING_TOP - 0.25], [0.12, CROSSING_TOP - 0.2], [0.12, CROSSING_TOP], [-0.3, CROSSING_TOP]]);
  mason.floor("trim", [0.8, 0.76, 0.68], crossing, CROSSING_TOP - 0.05);

  for (const sign of [-1, 1]) {
    const apse = sideApse(sign), wall = CROSSING.half * sign, face = wall + 0.5 * sign, [a0, a1] = [CROSSING.middle - 4.7, CROSSING.middle + 4.7];
    drawApse(mason, apse, [CROSSING.middle, wall], ground, isFine);
    // The gable above the apse.
    mason.wall("ashlar", WHITE, [a0, face], [a1, face], [CROSSING.middle, face * 2], 10.6, [[0, 11.2], [4.7, 13.7], [9.4, 11.2]]);
    for (const [end, away] of [[a0, -1], [a1, 1]]) {
      mason.wall("ashlar", WHITE, [end, wall], [end, face], [end + away, wall], 10.6, 11.2);
      const slope = (inner: number, up: number, out: number): [number, number, number] => [inner, up, wall + out * sign];
      const middle = CROSSING.middle, over = end + away * 0.35;
      mason.face("trim", CREAM, [slope(over, 11.05, 0.85), slope(middle, 13.75, 0.85), slope(middle, 14.05, 0.85), slope(over, 11.35, 0.85)], [0, 0, sign]);
      mason.face("trim", CREAM, [slope(over, 11.35, 0.85), slope(middle, 14.05, 0.85), slope(middle, 14.05, -1.2), slope(over, 11.35, -1.2)], [away * 2.7, 5.05, 0]);
      mason.face("trim", CREAM, [slope(over, 11.05, 0.85), slope(middle, 13.75, 0.85), slope(middle, 13.75, 0.45), slope(over, 11.05, 0.45)], [-away * 2.7, -5.05, 0]);
      if (isFine) for (let i = 1; i < 8; i++) {
        const share = i / 8, at = end + (middle - end) * share, up = 10.95 + 2.7 * share;
        mason.box("trim", CREAM, at - 0.13, at + 0.13, Math.min(face, face + 0.16 * sign), Math.max(face, face + 0.16 * sign), up - 0.45, up);
      }
    }
    mason.floor("trim", CREAM, rectangle([a0, a1, Math.min(wall, face), Math.max(wall, face)]), 10.6, false);
  }

  // The chancel and the main apse at the eastern end are lower.
  const east = lowest([CHANCEL[0], 46.7, CHANCEL[2], CHANCEL[3]]), chancel = rectangle(CHANCEL);
  wallsAround(mason, "ashlar", WHITE, chancel, east, 10.6, ({ from, to, length }) => (Math.abs(from[1] - to[1]) > 1 ? [1.9, length - 1.9] : [length / 2]).map((at) => ({ at, sill: 5.2, wide: 0.9, tall: 2.6, head: "round" as const, bars: isFine ? BARS : null, surround: 0.14 })), CREAM);
  cornice(mason, chancel, 10.6);
  mason.floor("trim", [0.8, 0.76, 0.68], chancel, 10.6);
  drawApse(mason, MAIN_APSE, [42.5, 0], east, isFine);

  drum(mason, [CROSSING.middle, 0], 9, [CROSSING_TOP - 0.1, 14.7, 20, 22.4, 24.4, TRINITY_TOP], isFine);
  for (const a of [-6.1, 6.1]) for (const b of [-7.9, 7.9]) drum(mason, [CROSSING.middle + a, b], 4.4, [CROSSING_TOP - 0.1, 13.4, 16.3, 17.6, 18.9, 20.5], isFine);
  // The eighth steeple is a small bell turret on the roof of the nave.
  drum(mason, [12.4, 0], 2.2, [NAVE_TOP - 0.1, 12.6, 14.6, 15.4, 16.1, 17.4], false);
}

function drawApse(mason: Mason, line: readonly Spot[], middle: Spot, ground: number, isFine: boolean): void {
  wallsAround(mason, "ashlar", WHITE, line, ground, APSE_TOP, ({ length, index }) => (length < 2 ? [] : [{
    at: length / 2, sill: 2.4, wide: Math.min(2.1, length * 0.6), tall: 5.3, head: "round", fill: index % 2 ? "stone" : "window", deep: 0.35, bars: isFine && index % 2 === 0 ? BARS : null, hasSill: false, surround: 0.24,
  }]), CREAM, false);
  cornice(mason, line, APSE_TOP, false);
  bandAround(mason, "trim", CREAM, line, [[0, 1.3], [0.16, 1.35], [0.16, 1.6], [0, 1.7]], false);
  // Half a dome of lead, in rings that shrink towards the wall.
  const rows = isFine ? 5 : 3;
  for (let row = 0; row < rows; row++) {
    const [low, high] = [row, row + 1].map((i) => ({ share: Math.cos((i / rows) * Math.PI * 0.5), up: APSE_TOP + 0.05 + Math.sin((i / rows) * Math.PI * 0.5) * 1.6 }));
    for (let i = 0; i + 1 < line.length; i++) {
      const at = (spot: Spot, { share, up }: { share: number; up: number }): [number, number, number] => [middle[0] + (spot[0] - middle[0]) * share, up, middle[1] + (spot[1] - middle[1]) * share];
      const [a, b] = [line[i], line[i + 1]], lit: [number, number, number] = [(a[0] + b[0]) / 2 - middle[0], ((high.share + low.share) / 2 < 0.5 ? 6 : 2.6), (a[1] + b[1]) / 2 - middle[1]];
      mason.face("metal", LEAD, high.share < 0.01 ? [at(a, low), at(b, low), at(a, high)] : [at(a, low), at(b, low), at(b, high), at(a, high)], lit);
    }
  }
}
