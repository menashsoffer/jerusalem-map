import type { Block, Mason, Opening, Rgb, Spot } from "./mason";
import { areaOf, outside } from "./mason";

/**
 * The King David Hotel. "Along" runs south on the front to King David Street, "out" runs west to the street.
 * The plan is the mapped outline. Heights and windows were measured in open photos, see docs/landmarks.md.
 */
const PLAN: readonly Spot[] = [
  [-30, 0], [-30, 3.3], [-46, 3.1], [-46.4, -26.5], [-30.5, -26.6], [-30.5, -22.1], [30.5, -22.1], [30.5, -25.9], [44, -25.9], [44, 4.6], [30.4, 4.6], [30.4, 0],
];
const TOP = 32.4, PARAPET = 34;
const PINK: Rgb = [0.95, 0.73, 0.59], PINK_ROUGH: Rgb = [0.88, 0.66, 0.52], CREAM: Rgb = [0.86, 0.76, 0.64], GREEN: Rgb = [0.22, 0.42, 0.36], RED: Rgb = [0.5, 0.05, 0.06], WHITE: Rgb = [0.84, 0.83, 0.8];

/** Rows of windows: sill, height, and whether the head is round. */
const ROWS: readonly (readonly [sill: number, tall: number, isRound: boolean])[] = [
  [29.3, 2.2, true], [26, 1.9, false], [19.1, 2.1, true], [15.3, 2.2, false], [11.5, 2.2, false], [7.6, 2.2, false], [4.3, 1.6, true], [2, 1.25, false],
];
/** Middles of the windows on the front, metres from the axis, read off the photo from the YMCA tower. */
const FRONT = [-27, -23.9, -20.9, -17.8, -14.7, -11.6, -8.5, -5.3, -1.05, 1.05, 5.4, 8.5, 11.5, 14.7, 17.8, 20.8, 23.9, 26.9];
const FRONT_NORTH = [-42.4, -38.2, -34], FRONT_SOUTH = [33.2, 37.3, 41.4];
const GARDEN = [-26.5, -22.3, -18, -13.8, -9.6, -5.4, 5.4, 9.6, 13.8, 18, 22.3, 26.5];

/** The ground that the hotel, its porch and its garden terrace take up: from and to along, from and to out. Nobody walks here. */
export const KING_DAVID_SOLID: readonly Block[] = [[-46.4, -30, -26.6, 3.3], [-30.5, 30.5, -22.1, 0], [30.4, 44, -25.9, 4.6], [-4.6, 4.6, 0, 5.6], [-28, 28, -36.5, -22]];

export function buildKingDavid(mason: Mason, groundAt: (along: number, out: number) => number, isFine: boolean): void {
  const isLeft = areaOf(PLAN) > 0;
  const windowsAt = (a: Spot, b: Spot): readonly number[] => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), isAlong = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
    if (!isAlong) {
      if (length < 9) return [];
      const count = Math.round((length - 4) / 4.4);
      return Array.from({ length: count }, (_, i) => length / 2 + (i - (count - 1) / 2) * 4.4);
    }
    const places = (a[1] + b[1]) / 2 > -11 ? [...FRONT, ...FRONT_NORTH, ...FRONT_SOUTH] : [...GARDEN, ...FRONT_NORTH, ...FRONT_SOUTH];
    return places.filter((at) => at > Math.min(a[0], b[0]) + 0.6 && at < Math.max(a[0], b[0]) - 0.6).map((at) => Math.abs(at - a[0]));
  };
  PLAN.forEach((a, i) => {
    const b = PLAN[(i + 1) % PLAN.length], outer = outside(a, b, isLeft), length = Math.hypot(b[0] - a[0], b[1] - a[1]), places = windowsAt(a, b);
    const at = (along: number): Spot => [a[0] + ((b[0] - a[0]) * along) / length, a[1] + ((b[1] - a[1]) * along) / length];
    const row = (sill: number, tall: number, isRound: boolean): Opening[] => places
      .filter((place) => sill > groundAt(...at(place)) + 0.5)
      // The entrance porch stands in front of the lowest windows in the middle.
      .filter((place) => !(sill < 7 && Math.abs(at(place)[0]) < 5 && at(place)[1] > -11))
      .map((place) => ({ at: place, sill, wide: 1.12, tall, head: isRound ? "round" : "flat", bars: isFine ? GREEN : null }));
    const floor = Math.min(groundAt(...a), groundAt(...b)) - 1.5;
    const rows = (from: number, to: number): Opening[] => ROWS.slice(from, to).flatMap((spec) => row(...spec));
    mason.wall("ashlar", PINK, a, b, outer, 25.2, TOP, rows(0, 2), CREAM);
    mason.wall("rough", PINK_ROUGH, a, b, outer, 21.6, 25.2);
    mason.wall("ashlar", PINK, a, b, outer, 6.8, 21.6, rows(2, 6), CREAM);
    mason.wall("rough", PINK_ROUGH, a, b, outer, floor, 6.8, rows(6, 8), CREAM);
    // Corners of rough stone frame every front.
    if (length > 9) {
      for (const [from, to] of [[0, 1.5], [length - 1.5, length]]) {
        const [c, d] = [at(from), at(to)], nudge = (spot: Spot): Spot => [spot[0] + ((outer[0] - (a[0] + b[0]) / 2) / length) * 0.05, spot[1] + ((outer[1] - (a[1] + b[1]) / 2) / length) * 0.05];
        for (const [low, high] of [[25.2, TOP], [6.8, 21.6]]) mason.wall("rough", PINK_ROUGH, nudge(c), nudge(d), outer, low, high);
      }
    }
  });
  mason.floor("trim", [0.72, 0.68, 0.6], PLAN, TOP + 0.1);
  const around = (profile: readonly (readonly [number, number])[], tint: Rgb = CREAM): void => mason.moulding("trim", tint, PLAN, true, !isLeft, profile);
  // The cornice that crowned the hotel until floors were added, the band under it, and the lines between the storeys.
  around([[0, 24.0], [0.5, 24.2], [1.15, 24.75], [1.2, 25.15], [1.0, 25.25], [0, 25.45]]);
  around([[0, 21.3], [0.35, 21.5], [0.75, 21.95], [0.78, 22.25], [0, 22.45]]);
  mason.moulding("rough", PINK_ROUGH, PLAN, true, !isLeft, [[0.12, 22.4], [0.45, 24.05]]);
  around([[0, 17.75], [0.14, 17.8], [0.16, 18], [0, 18.08]]);
  around([[0, 6.6], [0.18, 6.66], [0.2, 6.88], [0, 6.98]]);
  around([[0, 31.9], [0.2, 32], [0.55, 32.4], [0.58, 32.65], [0.12, 32.75], [0.12, PARAPET - 0.12], [0.2, PARAPET - 0.1], [0.2, PARAPET], [-0.22, PARAPET], [-0.22, TOP]]);
  PLAN.forEach((a, i) => {
    const b = PLAN[(i + 1) % PLAN.length], length = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.max(1, Math.round(length / 5));
    for (let post = 0; post < count; post++) {
      const x = a[0] + ((b[0] - a[0]) * post) / count, y = a[1] + ((b[1] - a[1]) * post) / count;
      mason.box("trim", CREAM, x - 0.28, x + 0.28, y - 0.28, y + 0.28, PARAPET - 0.7, PARAPET + 0.3);
    }
  });

  const balcony = (middle: number, wide: number, level: number, wall: number, out: number): void => {
    const sign = Math.sign(out), b0 = Math.min(wall, wall + out), b1 = Math.max(wall, wall + out);
    mason.box("trim", CREAM, middle - wide / 2, middle + wide / 2, b0, b1, level - 0.2, level);
    mason.box("trim", CREAM, middle - wide / 2, middle + wide / 2, wall + out - sign * 0.18 - 0.0, wall + out, level, level + 0.95);
    for (const end of [middle - wide / 2, middle + wide / 2 - 0.18]) mason.box("trim", CREAM, end, end + 0.18, b0, b1, level, level + 0.95);
  };
  for (const level of [14.6, 10.8, 6.9]) {
    for (const middle of [-16.25, 0, 16.25]) if (level > 7 || middle !== 0) balcony(middle, 4.6, level, 0, 1.35);
    balcony(-38.2, 3, level, 3.2, 1.35);
    balcony(37.3, 3, level, 4.6, 1.35);
  }
  // The porch: carriages drive under it, and its roof is a terrace with flags.
  const porchGround = groundAt(0, 5) - 1;
  mason.wall("rough", PINK_ROUGH, [-4.6, 5.6], [4.6, 5.6], [0, 9], porchGround, 5.4, [{ at: 4.6, sill: porchGround + 0.4, wide: 4.4, tall: 4.7 - porchGround - 0.4, head: "round", deep: 3.2, fill: "dark", surround: 0.35 }], CREAM);
  for (const side of [-4.6, 4.6]) mason.wall("rough", PINK_ROUGH, [side, 0], [side, 5.6], [side * 2, 2], porchGround, 5.4);
  mason.floor("trim", CREAM, [[-4.6, 0], [4.6, 0], [4.6, 5.6], [-4.6, 5.6]], 5.4);
  mason.moulding("trim", CREAM, [[-4.6, 0], [-4.6, 5.6], [4.6, 5.6], [4.6, 0]], false, true, [[0, 5.1], [0.22, 5.2], [0.22, 5.5], [0.02, 5.55], [0.02, 6.3], [-0.2, 6.3], [-0.2, 5.4]]);
  [-2.2, 0, 2.2].forEach((at) => {
    mason.turned("metal", WHITE, [at, 4.9], [[0.05, 5.4], [0.03, 10.4]], 6);
    mason.box("metal", at === 0 ? [0.75, 0.78, 0.85] : WHITE, at + 0.05, at + 1.5, 4.88, 4.92, 9.2, 10.2);
  });

  // The garden front: wide windows on the axis, and the terrace with red awnings that faces the Old City.
  for (const [sill, tall] of [[29, 2.5], [25.8, 2.1], [18.9, 2.3], [15.1, 2.4], [11.3, 2.4]]) {
    mason.wall("trim", CREAM, [-2.6, -22.3], [2.6, -22.3], [0, -40], sill - 0.3, sill + tall + 0.3, [{ at: 2.6, sill, wide: 4.4, tall, deep: 0.12, bars: isFine ? GREEN : null, hasSill: false }], CREAM);
    if (sill < 19) mason.box("metal", RED, -2.8, 2.8, -23.7, -22.2, sill + tall - 0.1, sill + tall + 0.12);
  }
  const garden = Math.min(groundAt(-28, -38), groundAt(28, -38), groundAt(0, -38)) - 1.5, terrace = 4.1;
  mason.wall("rough", PINK_ROUGH, [-28, -35], [28, -35], [0, -60], garden, terrace, Array.from({ length: 9 }, (_, i) => ({ at: 4 + i * 6, sill: terrace - 3.4, wide: 3.4, tall: 2.6, head: "round" as const, deep: 1.2, fill: "dark" as const })), CREAM);
  for (const side of [-28, 28]) mason.wall("rough", PINK_ROUGH, [side, -35], [side, -22], [side * 2, -30], garden, terrace);
  mason.floor("trim", [0.76, 0.7, 0.6], [[-28, -35], [28, -35], [28, -22], [-28, -22]], terrace);
  mason.moulding("trim", CREAM, [[-28, -22], [-28, -35], [28, -35], [28, -22]], false, false, [[0, terrace - 0.2], [0.15, terrace - 0.1], [0.15, terrace + 0.05], [0, terrace + 0.1], [0, terrace + 0.9], [-0.2, terrace + 0.9], [-0.2, terrace]]);
  for (let i = 0; i < 9; i++) mason.vault("metal", RED, [-24 + i * 6, -36.5], [-24 + i * 6, -35], 1.9, terrace - 2.1, 1.5);
  for (let i = 0; i < 10; i++) {
    const at = -22.5 + i * 5;
    mason.turned("metal", WHITE, [at, -29.5], [[1.7, terrace + 2.3], [0, terrace + 3]], 8, false);
    mason.turned("metal", WHITE, [at, -29.5], [[0.04, terrace], [0.04, terrace + 2.4]], 5);
  }
  // On the roof: white tanks in a row, machines and stair heads.
  for (let i = 0; i < 6; i++) mason.turned("trim", WHITE, [-12 + i * 4.2, -15.5], [[1.75, TOP], [1.75, TOP + 2.3], [0, TOP + 2.7]], 10);
  mason.box("ashlar", PINK, -26, -19, -14, -8, TOP, TOP + 3);
  mason.box("ashlar", PINK, 18, 24, -13, -7, TOP, TOP + 3.2);
  for (let i = 0; i < 5; i++) mason.box("trim", WHITE, -14 + i * 5.4, -9.8 + i * 5.4, -6.5, -3.5, TOP + 0.2, TOP + 2.2);
}
