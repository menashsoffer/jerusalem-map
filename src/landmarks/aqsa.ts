import type { Block, Mason, Opening, Rgb, Spot } from "./mason";
import { bandAround, manySided, rectangle, sidesOf } from "./shapes";

/**
 * Al-Aqsa Mosque. "Along" runs east on the northern front, "out" runs north, and "up" is measured from the esplanade.
 * The outline is mapped. Seven arches of the porch, their order and the shape of the roofs follow open photos. Heights are estimates, see docs/landmarks.md.
 */
const STONE: Rgb = [0.9, 0.83, 0.7], PALE: Rgb = [0.93, 0.89, 0.8], LEAD: Rgb = [0.21, 0.23, 0.25], ROOF: Rgb = [0.55, 0.54, 0.5], WHITE: Rgb = [1, 1, 1], BARS: Rgb = [0.6, 0.62, 0.6];

const HALF = 27.7, PORCH = 6.4, SOUTH = -80.8, NAVE = 7.1, DOME_AT = -67, DOME_R = 7.6;
const PORCH_TOP = 9.6, AISLE_TOP = 9.4, NAVE_EAVES = 13.6, NAVE_TOP = 16.6, DRUM_TOP = 18.6;
export const AQSA_TOP = 30;
/** The small rooms on the eastern side, in steps. */
const EAST: readonly Block[] = [[HALF, 32, -61.5, -55.2], [HALF, 36, -71.4, -61.5], [HALF, 52.8, SOUTH, -71.4]];
export const AQSA_SOLID: readonly Block[] = [[-HALF, HALF, SOUTH, -PORCH], [-67, -HALF, SOUTH, -61.2], ...EAST, ...[-1, 1].map((sign): Block => [sign * HALF - 1, sign * HALF + 1, -PORCH, 0])];

export function buildAqsa(mason: Mason, _: unknown, isFine: boolean, steps: number): void {
  porch(mason, isFine);
  // Aisles with flat roofs on both sides of the higher nave.
  for (const sign of [-1, 1]) {
    const [near, far] = [sign * NAVE, sign * HALF], side: Opening[] = Array.from({ length: 11 }, (_, i): Opening => ({ at: 5 + i * 5.9, sill: 4.4, wide: 1.7, tall: 3.2, head: "pointed", bars: isFine ? BARS : null, surround: 0.14 }));
    mason.wall("ashlar", STONE, [far, -PORCH], [far, SOUTH], [far + sign * 9, -40], -1.5, AISLE_TOP, side, PALE);
    mason.wall("ashlar", STONE, [near, SOUTH], [far, SOUTH], [far, SOUTH - 9], -1.5, AISLE_TOP);
    mason.floor("trim", ROOF, rectangle([Math.min(near, far), Math.max(near, far), SOUTH, -PORCH]), AISLE_TOP - 0.7);
    mason.wall("ashlar", STONE, [far - sign * 0.6, -PORCH], [far - sign * 0.6, SOUTH], [0, -40], AISLE_TOP - 0.8, AISLE_TOP);
    mason.floor("trim", PALE, rectangle([Math.min(far, far - sign * 0.6), Math.max(far, far - sign * 0.6), SOUTH, -PORCH]), AISLE_TOP);
    // Ridges of the aisle roofs.
    for (const at of [0.36, 0.72]) {
      const middle = near + (far - near) * at;
      gable(mason, middle, 2.4, -PORCH - 4, DOME_AT + 12, AISLE_TOP - 0.7, AISLE_TOP + 0.75, LEAD);
    }
    // The upper windows of the nave.
    const upper: Opening[] = Array.from({ length: 9 }, (_, i): Opening => ({ at: 4 + i * 5.3, sill: AISLE_TOP + 1.1, wide: 1.5, tall: 2.3, head: "round", bars: isFine ? BARS : null, hasSill: false, surround: 0.12 }));
    mason.wall("ashlar", STONE, [near, -PORCH], [near, DOME_AT + 9], [far, -40], AISLE_TOP - 0.7, NAVE_EAVES, upper, PALE);
  }
  mason.wall("ashlar", STONE, [-NAVE, -PORCH], [NAVE, -PORCH], [0, 9], PORCH_TOP - 1, [[0, NAVE_EAVES], [NAVE, NAVE_TOP], [NAVE * 2, NAVE_EAVES]], [{ at: NAVE, sill: PORCH_TOP + 1.6, wide: 2.6, tall: 3, head: "pointed", bars: isFine ? BARS : null, surround: 0.2 }], PALE);
  gable(mason, 0, NAVE + 0.35, -PORCH, DOME_AT + 8, NAVE_EAVES, NAVE_TOP, LEAD);

  // The southern wall behind the prayer niche.
  mason.wall("ashlar", STONE, [-NAVE, SOUTH], [NAVE, SOUTH], [0, SOUTH - 9], -1.5, AISLE_TOP + 1.2, [-1, 0, 1].map((shift): Opening => ({ at: NAVE + shift * 3.6, sill: 5.6, wide: 1.5, tall: 2.6, head: "round", bars: isFine ? BARS : null, surround: 0.14 })), PALE);
  mason.wall("ashlar", STONE, [-NAVE, SOUTH + 0.6], [NAVE, SOUTH + 0.6], [0, 0], AISLE_TOP - 0.8, AISLE_TOP + 1.2);
  mason.floor("trim", PALE, rectangle([-NAVE, NAVE, SOUTH, SOUTH + 0.6]), AISLE_TOP + 1.2);
  mason.floor("trim", ROOF, rectangle([-NAVE, NAVE, SOUTH, DOME_AT - 8]), AISLE_TOP - 0.7);

  // The crossing under the dome, with a transept to each side.
  const crossing = rectangle([-10.2, 10.2, DOME_AT - 10, DOME_AT + 10]);
  mason.prism("ashlar", STONE, crossing, AISLE_TOP - 0.8, 14.2, { skin: "trim", tint: ROOF });
  bandAround(mason, "trim", PALE, crossing, [[0, 13.8], [0.25, 14.05], [0.25, 14.3], [0, 14.35]]);
  for (const sign of [-1, 1]) {
    mason.wall("ashlar", STONE, [sign * 10.2, DOME_AT - 6], [sign * 24, DOME_AT - 6], [0, SOUTH - 9], AISLE_TOP - 0.7, 12.4);
    mason.wall("ashlar", STONE, [sign * 10.2, DOME_AT + 6], [sign * 24, DOME_AT + 6], [0, 9], AISLE_TOP - 0.7, 12.4, [6.9].map((at) => ({ at, sill: AISLE_TOP + 0.5, wide: 1.4, tall: 1.9, head: "round" as const, bars: isFine ? BARS : null })), PALE);
    mason.wall("ashlar", STONE, [sign * 24, DOME_AT - 6], [sign * 24, DOME_AT + 6], [sign * 40, DOME_AT], AISLE_TOP - 0.7, [[0, 12.4], [6, 14], [12, 12.4]]);
    for (const half of [-1, 1]) mason.face("metal", LEAD, [[sign * 10.2, 14, DOME_AT], [sign * 24.3, 14, DOME_AT], [sign * 24.3, 12.3, DOME_AT + half * 6.3], [sign * 10.2, 12.3, DOME_AT + half * 6.3]], [0, 1, half * 0.27]);
  }
  const drum = manySided([0, DOME_AT], DOME_R * 2 + 0.5, isFine ? 16 : 12);
  for (const { from, to, outer, length } of sidesOf(drum)) mason.wall("ashlar", PALE, from, to, outer, 13.9, DRUM_TOP, [{ at: length / 2, sill: 15.4, wide: length * 0.42, tall: 2, head: "round", hasSill: false, bars: isFine ? BARS : null, surround: 0.1 }], PALE);
  bandAround(mason, "trim", PALE, drum, [[0, DRUM_TOP - 0.3], [0.35, DRUM_TOP - 0.05], [0.35, DRUM_TOP + 0.15], [0, DRUM_TOP + 0.2]]);
  leadDome(mason, [0, DOME_AT], DRUM_TOP + 0.1, DOME_R, 8.6, isFine);
  mason.turned("gold", WHITE, [0, DOME_AT], [[0.5, DRUM_TOP + 8.55], [0.2, DRUM_TOP + 9], [0.38, DRUM_TOP + 9.4], [0.1, DRUM_TOP + 9.8], [0.26, DRUM_TOP + 10.1], [0.06, DRUM_TOP + 10.5], [0.04, DRUM_TOP + 11.4]], isFine ? 10 : 6);

  // The long hall to the west and the small one to the east.
  const west: Opening[] = Array.from({ length: 8 }, (_, i): Opening => ({ at: 3 + i * 4.8, sill: 2.4, wide: 1.5, tall: 2.6, head: "pointed", bars: isFine ? BARS : null }));
  mason.wall("rough", STONE, [-67, -61.2], [-HALF, -61.2], [-50, 0], -1.5, 7.4, west, PALE);
  mason.wall("rough", STONE, [-67, -61.2], [-67, SOUTH], [-90, -70], -1.5, 7.4);
  mason.wall("rough", STONE, [-67, SOUTH], [-HALF, SOUTH], [-50, -99], -1.5, 7.4);
  mason.floor("trim", ROOF, rectangle([-67, -HALF, SOUTH, -61.2]), 7.2);
  for (const at of [-66.2, -75.8]) for (let i = 0; i < 4; i++) mason.vault("trim", PALE, [-62 + i * 9, at - 4], [-62 + i * 9, at + 4], 3.6, 7.2, 1.2);
  for (const block of EAST) mason.prism("rough", STONE, rectangle(block), -1.5, 6, { skin: "trim", tint: ROOF });
  void steps;
}

/** Seven pointed arches before the doors. The middle one is wider and stands under a crenellated gable. */
function porch(mason: Mason, isFine: boolean): void {
  const widths = [6.9, 7.3, 7.3, 0, 7.3, 7.3, 6.9], middle = HALF * 2 - widths.reduce((sum, wide) => sum + wide, 0);
  widths[3] = middle;
  let at = -HALF;
  widths.forEach((wide, i) => {
    const from = at, to = at + wide, isMiddle = i === 3, top = isMiddle ? 13 : PORCH_TOP, tall = isMiddle ? 9.4 : 7.2, arch = wide * (isMiddle ? 0.56 : 0.6);
    at = to;
    const opening: Opening = { at: wide / 2, sill: 0.05, wide: arch, tall, head: "pointed", deep: 1.5, fill: "none", surround: isMiddle ? 0.75 : 0.45 };
    const edge: [number, number][] = isMiddle ? [[0, top - 1.2], [wide * 0.5, top + 0.5], [wide, top - 1.2]] : [[0, top], [wide, top]];
    mason.wall("ashlar", PALE, [from, 0], [to, 0], [from, 9], -0.6, edge, [opening, ...(isMiddle && isFine ? [-1, 1].map((side): Opening => ({ at: wide / 2 + side * (arch / 2 + 1.35), sill: 6, wide: 0.9, tall: 2.6, head: "round", fill: "stone", deep: 0.25 })) : [])], STONE);
    mason.wall("ashlar", STONE, [from, -1.5], [to, -1.5], [from, -9], -0.6, isMiddle ? top - 1.2 : top, [{ ...opening, deep: 0.02, surround: 0 }], STONE);
    mason.floor("trim", ROOF, rectangle([from, to, -1.5, 0]), isMiddle ? top - 1.2 : top);
    // The door behind each arch.
    mason.wall("ashlar", STONE, [from, -PORCH], [to, -PORCH], [from, 0], -0.6, PORCH_TOP - 0.6, [{ at: wide / 2, sill: 0.1, wide: isMiddle ? 3.4 : 2.3, tall: isMiddle ? 5.6 : 4, head: "flat", deep: 0.4, fill: "wood", surround: 0.3 }], PALE);
    // Battlements like small steps.
    const pieces = Math.round(wide / 1.05);
    for (let k = 0; k < pieces; k++) {
      const mid = from + ((k + 0.5) * wide) / pieces, up = isMiddle ? top + 0.5 - 1.7 * Math.abs((k + 0.5) / pieces - 0.5) * 2 : top;
      mason.box("trim", PALE, mid - 0.36, mid + 0.36, -0.45, 0, up - 0.25, up + 0.42);
      if (isFine) mason.box("trim", PALE, mid - 0.17, mid + 0.17, -0.45, 0, up + 0.42, up + 0.78);
    }
  });
  for (const sign of [-1, 1]) {
    mason.wall("ashlar", STONE, [sign * HALF, 0], [sign * HALF, -PORCH], [sign * 40, -3], -0.6, PORCH_TOP, [{ at: PORCH / 2 + 0.4, sill: 0.05, wide: 3.2, tall: 6, head: "pointed", deep: 0.6, fill: "stone" }], PALE);
    mason.wall("ashlar", STONE, [sign * (HALF - 0.7), 0], [sign * (HALF - 0.7), -PORCH], [0, -3], -0.6, PORCH_TOP - 0.7);
  }
  // The ceiling is higher behind the middle arch, which reaches above the others.
  const half = middle / 2, high = 10.6;
  for (const [from, to] of [[-HALF, -half], [half, HALF]]) {
    mason.floor("trim", ROOF, rectangle([from, to, -PORCH, -1.4]), PORCH_TOP - 0.7);
    mason.floor("trim", STONE, rectangle([from, to, -PORCH, -1.4]), PORCH_TOP - 0.9, false);
  }
  mason.floor("trim", ROOF, rectangle([-half, half, -PORCH, -1.4]), high + 0.2);
  mason.floor("trim", STONE, rectangle([-half, half, -PORCH, -1.4]), high, false);
  mason.wall("ashlar", STONE, [-half, -PORCH], [half, -PORCH], [0, 0], PORCH_TOP - 0.7, high + 0.2);
  for (const sign of [-1, 1]) for (const facing of [0, sign * 40]) mason.wall("ashlar", STONE, [sign * half, -PORCH], [sign * half, -1.4], [facing, -3], PORCH_TOP - 0.9, high + 0.2);
}

/** A roof with two slopes whose ridge runs from north to south. */
function gable(mason: Mason, middle: number, half: number, from: number, to: number, eaves: number, top: number, tint: Rgb): void {
  for (const sign of [-1, 1]) mason.face("metal", tint, [[middle, top, from], [middle, top, to], [middle + sign * half, eaves, to], [middle + sign * half, eaves, from]], [sign * (top - eaves), half, 0]);
  for (const [end, sign] of [[from, 1], [to, -1]]) mason.face("trim", STONE, [[middle - half, eaves, end], [middle + half, eaves, end], [middle, top, end]], [0, 0, sign]);
}

/** A dome of lead sheets with raised seams, a little pointed. */
export function leadDome(mason: Mason, middle: Spot, base: number, radius: number, tall: number, isFine: boolean, tint: Rgb = LEAD): void {
  const rows = isFine ? 14 : 8, sides = isFine ? 48 : 24, profile = Array.from({ length: rows + 1 }, (_, i): [number, number] => {
    const angle = (i / rows) * (Math.PI / 2);
    return [Math.cos(angle) * radius * (1 - 0.04 * Math.sin(angle) ** 2), base + Math.sin(angle) * tall];
  });
  profile[rows][0] = 0;
  mason.turned("metal", tint, middle, profile, sides);
  if (!isFine) return;
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2, across: Spot = [-Math.sin(angle), Math.cos(angle)];
    for (let k = 0; k + 2 < rows; k++) {
      const spot = ([r, up]: readonly [number, number], side: number, lift: number): readonly [number, number, number] => [middle[0] + Math.cos(angle) * (r + lift) + across[0] * side, up + lift * 0.5, middle[1] + Math.sin(angle) * (r + lift) + across[1] * side];
      const lit = [Math.cos(angle) * (tall / radius), (k + 0.5) / rows * 1.6, Math.sin(angle) * (tall / radius)] as const;
      mason.face("metal", [tint[0] * 1.45, tint[1] * 1.45, tint[2] * 1.45], [spot(profile[k], -0.06, 0.07), spot(profile[k], 0.06, 0.07), spot(profile[k + 1], 0.06, 0.07), spot(profile[k + 1], -0.06, 0.07)], lit);
    }
  }
}
