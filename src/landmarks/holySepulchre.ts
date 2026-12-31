import type { Block, Mason, Opening, Placing, Rgb, Spot } from "./mason";
import { leadDome } from "./aqsa";
import { bandAround, manySided, rectangle, sidesOf, wallsAround } from "./shapes";

/**
 * The Church of the Holy Sepulchre. "Along" runs east from the dome over the crossing, "out" runs south to the forecourt.
 * The outline is mapped. The place of the domes and all heights are estimates from open photos, see docs/landmarks.md.
 */
const STONE: Rgb = [0.9, 0.82, 0.67], WORN: Rgb = [0.84, 0.75, 0.6], TRIM: Rgb = [0.87, 0.79, 0.65], ROOF: Rgb = [0.6, 0.57, 0.5], LEAD: Rgb = [0.42, 0.44, 0.46], PALE: Rgb = [0.86, 0.84, 0.78], GOLD: Rgb = [1, 1, 1], WOOD: Rgb = [0.24, 0.16, 0.09];
export const SEPULCHRE_PLACE: Placing = { x: 1214, y: 768.6, z: 500.5, along: [0.99621, -0.08696], side: 1 };
const FRONT = 22.5, FACE: readonly [number, number] = [-9, 3.3], TOP = 11.5;
/** Estimates: from and to along, from and to out, metres above the common roof, and small domes. */
const ROOFS: readonly (readonly [number, number, number, number, number, number])[] = [[-50, -40, -12, 14, 1.6, 0], [-46, -36, 22, 34, 1.2, 2], [-34, -22, 28, 42, 2.1, 1], [-30, -14, -24, -15, 1.4, 3], [12, 30, 20, 34, 1.5, 2], [30, 44, -10, 4, 2.2, 1], [4, 11, 26, 34, 1.1, 1]];
const ROTUNDA: Spot = [-27.5, 0.5], CROSSING: Spot = [0, 0], TOWER: Block = [-17.6, -9, 18, 26.4];
export const SEPULCHRE_TOP = 33;
export const SEPULCHRE_SOLID: readonly Block[] = [TOWER];

export function buildHolySepulchre(mason: Mason, ground: (along: number, out: number) => number, isFine: boolean, _: number, outline: readonly Spot[]): void {
  // The mass of chapels and monasteries around the church, with small windows.
  const low = Math.min(...outline.map(([a, b]) => ground(a, b))) - 1.5;
  wallsAround(mason, "rough", STONE, outline, low, TOP - 2.4, ({ length, outer }) => (length < 6 || (outer[1] > 12 && outer[0] > -20 && outer[0] < 12) ? [] : Array.from({ length: Math.floor(length / 5.5) }, (_, i): Opening => ({ at: (length / Math.floor(length / 5.5)) * (i + 0.5), sill: 5, wide: 0.9, tall: 1.5, head: "round" }))), TRIM);
  mason.floor("trim", ROOF, outline, TOP - 2.8);
  bandAround(mason, "trim", TRIM, outline, [[0, TOP - 2.7], [0.12, TOP - 2.6], [0.12, TOP - 2.35], [-0.4, TOP - 2.35]]);
  front(mason, ground, isFine);
  bellTower(mason, ground, isFine);

  // The transept and choir under the smaller dome.
  const cross: readonly Block[] = [[-9, 9, -14, FRONT - 0.8], [-12, 19, -7.5, 7.5]];
  for (const block of cross) mason.prism("ashlar", WORN, rectangle(block), TOP - 3, TOP + 3.6, { skin: "trim", tint: ROOF });
  mason.prism("ashlar", WORN, manySided([19, 0], 13, 12), TOP - 3, TOP + 2.6, { skin: "trim", tint: ROOF });
  const drum = manySided(CROSSING, 13.4, 16), base = TOP + 3.4, spring = base + 5.6;
  for (const { from, to, outer, length, index } of sidesOf(drum)) mason.wall("ashlar", PALE, from, to, outer, base, spring, [{ at: length / 2, sill: base + 1.5, wide: length * 0.46, tall: 2.7, head: "round", deep: 0.35, fill: index % 2 ? "stone" : "window", hasSill: false, surround: 0.16 }], TRIM);
  bandAround(mason, "trim", TRIM, drum, [[0, spring - 0.3], [0.4, spring], [0.4, spring + 0.25], [0, spring + 0.3]]);
  leadDome(mason, CROSSING, spring + 0.2, 6.6, 6.2, isFine, [0.62, 0.61, 0.57]);
  cross3d(mason, CROSSING, spring + 6.2, 2.4);

  // The rotunda over the tomb: a round wall, a low drum and the great dome with a lantern of glass at its top.
  const wide = isFine ? 48 : 24, rise = TOP + 7.6;
  mason.turned("ashlar", WORN, ROTUNDA, [[17.4, TOP - 3], [17.4, TOP + 1.2], [12.2, TOP + 2.6]], wide);
  const wall = manySided(ROTUNDA, 23.4, 18);
  for (const { from, to, outer, length } of sidesOf(wall)) mason.wall("ashlar", STONE, from, to, outer, TOP + 1.4, rise, [{ at: length / 2, sill: TOP + 3.4, wide: 1.5, tall: 2.7, head: "round", deep: 0.35, hasSill: false, surround: 0.2 }], TRIM);
  bandAround(mason, "trim", TRIM, wall, [[0, rise - 0.4], [0.5, rise - 0.05], [0.5, rise + 0.25], [0, rise + 0.35]]);
  leadDome(mason, ROTUNDA, rise + 0.3, 11.5, 10.4, isFine, LEAD);
  mason.turned("lit", GOLD, ROTUNDA, [[2.6, rise + 10.35], [2.4, rise + 10.9], [1.4, rise + 11.5], [0, rise + 11.8]], isFine ? 16 : 8);
  cross3d(mason, ROTUNDA, rise + 11.6, 2.8);
  // Higher and lower roofs of the chapels around, some with small domes.
  for (const [a0, a1, b0, b1, up, domes] of ROOFS) {
    mason.prism("rough", STONE, rectangle([a0, a1, b0, b1]), TOP - 3, TOP - 2.8 + up, { skin: "trim", tint: PALE });
    for (let i = 0; i < domes; i++) leadDome(mason, [a0 + ((a1 - a0) * (i + 0.5)) / domes, (b0 + b1) / 2], TOP - 2.9 + up, Math.min(2.1, Math.min((a1 - a0) / domes, b1 - b0) * 0.4), 1.4, false, PALE);
  }
  // Monks live on this roof.
  for (const [a, b, size] of [[24, 8, 3], [30, 12, 2.6], [33, -4, 3.4], [22, -13, 3], [-8, -24, 3.2], [2, -21, 2.8]]) mason.box("trim", PALE, a - size / 2, a + size / 2, b - size / 2, b + size / 2, TOP - 2.8, TOP - 0.4);
}

/** The Crusader front: two pointed doors, the right one walled up, and two windows above a carved ledge. */
function front(mason: Mason, ground: (along: number, out: number) => number, isFine: boolean): void {
  const [from, to] = FACE, floor = ground((from + to) / 2, FRONT + 4), length = to - from, ledge = floor + 7.1, top = floor + 14.6;
  const doors = [length * 0.29, length * 0.71];
  mason.wall("ashlar", STONE, [from, FRONT], [to, FRONT], [0, 40], floor - 1, ledge, doors.map((at): Opening => ({ at, sill: floor, wide: 3.9, tall: 6, head: "pointed", deep: 0.55, fill: "stone", surround: 0.55 })), TRIM);
  mason.wall("ashlar", STONE, [from, FRONT], [to, FRONT], [0, 40], ledge, top, doors.map((at): Opening => ({ at, sill: ledge + 1.1, wide: 3.1, tall: 4.7, head: "pointed", deep: 0.5, fill: "stone", surround: 0.5 })), TRIM);
  doors.forEach((at, i) => {
    const middle = from + at, inner = FRONT - 0.5;
    if (i === 0) mason.wall("metal", WOOD, [middle - 1.25, inner], [middle + 1.25, inner], [0, 40], floor, floor + 3.9);
    else mason.wall("rough", WORN, [middle - 1.4, inner], [middle + 1.4, inner], [0, 40], floor, floor + 3.9);
    mason.wall("trim", TRIM, [middle - 1.7, inner + 0.08], [middle + 1.7, inner + 0.08], [0, 40], floor + 3.9, floor + 4.6);
    mason.wall("glass", GOLD, [middle - 0.8, inner + 0.03], [middle + 0.8, inner + 0.03], [0, 40], ledge + 1.3, ledge + 3.9);
    // Second and third rings of the arch, and the columns beside the doors.
    for (const [sill, wide, tall] of [[floor, 3.9, 6], [ledge + 1.1, 3.1, 4.7]]) {
      mason.wall("trim", TRIM, [middle - wide / 2 - 0.01, FRONT - 0.28], [middle + wide / 2 + 0.01, FRONT - 0.28], [0, 40], sill, sill + tall, [{ at: wide / 2, sill: sill + 0.001, wide: wide - 0.7, tall: tall - 0.55, head: "pointed", deep: 0.25, fill: "none" }], TRIM);
      if (isFine) for (const side of [-1, 1]) for (const shift of [0, 0.34]) mason.turned("trim", PALE, [middle + side * (wide / 2 - 0.16 - shift * 0.9), FRONT - 0.12 - shift], [[0.18, sill], [0.12, sill + 0.25], [0.11, sill + tall * 0.5], [0.2, sill + tall * 0.58]], 7);
    }
  });
  for (const [at, reach] of [[ledge, 0.45], [top, 0.5]]) bandAround(mason, "trim", TRIM, [[to, FRONT - 0.4], [to, FRONT], [from, FRONT], [from, FRONT - 0.4]], [[0, at - 0.5], [reach * 0.5, at - 0.3], [reach, at - 0.05], [reach, at + 0.12], [0, at + 0.15]], false);
  for (const side of [from, to]) mason.wall("ashlar", STONE, [side, FRONT], [side, FRONT - 6], [side + (side === from ? -9 : 9), FRONT - 3], TOP - 3, top);
  mason.floor("trim", ROOF, rectangle([from, to, FRONT - 6, FRONT]), top - 0.1);
  mason.wall("ashlar", STONE, [from, FRONT - 6], [to, FRONT - 6], [0, -40], TOP - 3, top);
  // The ladder that has leaned under the right window for centuries.
  const foot = from + doors[1] - 0.9;
  for (const rail of [0, 0.42]) mason.box("metal", WOOD, foot + rail, foot + rail + 0.06, FRONT + 0.12, FRONT + 0.2, ledge + 0.12, ledge + 2.3);
  for (let i = 0; i < 6; i++) mason.box("metal", WOOD, foot, foot + 0.46, FRONT + 0.13, FRONT + 0.18, ledge + 0.35 + i * 0.35, ledge + 0.4 + i * 0.35);
  // The steps on the right led to a chapel of the Crusaders, whose small dome stands beside the front.
  for (let i = 0; i < 12; i++) mason.box("trim", TRIM, to - 1.5, to + 0.2, FRONT + 4 - i * 0.32, FRONT + 4.32 - i * 0.32, floor - 0.6, floor + 0.24 * (i + 1));
  mason.prism("ashlar", STONE, manySided([to + 3, FRONT + 2.6], 4.4, 8), TOP - 3, TOP - 1.2, { skin: "trim", tint: ROOF });
  leadDome(mason, [to + 3, FRONT + 2.6], TOP - 1.3, 1.95, 1.7, false, PALE);
}

/** The bell tower left of the front. Its top fell in 1545 and was closed with a low roof of tiles. */
function bellTower(mason: Mason, ground: (along: number, out: number) => number, isFine: boolean): void {
  const ring = rectangle(TOWER), floor = ground(TOWER[1] + 3, TOWER[3]), top = floor + 23.5, belfry = floor + 15.6;
  wallsAround(mason, "ashlar", WORN, ring, floor - 1.5, belfry, ({ length }) => [{ at: length / 2, sill: floor + 1, wide: 3, tall: 5, head: "pointed", deep: 0.4, fill: "stone", surround: 0.3 }, { at: length / 2, sill: floor + 9, wide: 1.5, tall: 3.4, head: "pointed", deep: 0.4, surround: 0.3 }], TRIM);
  wallsAround(mason, "ashlar", WORN, ring, belfry, top, ({ length }) => [-1, 1].map((side): Opening => ({ at: length / 2 + side * 1.75, sill: belfry + 1.5, wide: 2.2, tall: 4.7, head: "pointed", deep: 0.7, fill: "dark", hasSill: false, surround: 0.28 })), TRIM);
  for (const up of [floor + 7.3, belfry, top]) bandAround(mason, "trim", TRIM, ring, [[0, up - 0.3], [0.28, up - 0.08], [0.28, up + 0.16], [0, up + 0.2]]);
  for (const [a, b] of ring) for (const up of [belfry]) mason.box("ashlar", WORN, a - 0.5, a + 0.5, b - 0.5, b + 0.5, up - 15, top - 0.2);
  const middle: Spot = [(TOWER[0] + TOWER[1]) / 2, (TOWER[2] + TOWER[3]) / 2];
  mason.floor("trim", ROOF, ring, top);
  mason.turned("tiles", [1, 1, 1], middle, [[6.1, top + 0.1], [0, top + 2]], 4, false, Math.PI / 4);
  void isFine;
}

function cross3d(mason: Mason, [a, b]: Spot, foot: number, tall: number): void {
  mason.turned("gold", GOLD, [a, b], [[0.12, foot - 0.4], [0.3, foot], [0.12, foot + 0.3]], 8);
  mason.box("gold", GOLD, a - 0.08, a + 0.08, b - 0.08, b + 0.08, foot, foot + tall);
  mason.box("gold", GOLD, a - tall * 0.27, a + tall * 0.27, b - 0.08, b + 0.08, foot + tall * 0.62, foot + tall * 0.62 + 0.16);
}
