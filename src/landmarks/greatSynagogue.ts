import type { Block, Mason, Opening, Rgb, Spot } from "./mason";
import { bandAround, rectangle, wallsAround } from "./shapes";

/**
 * The Great Synagogue. "Along" runs south on the front to King George Street, "out" runs to the street.
 * The plan is the mapped outline. Heights were measured in open photos, see docs/landmarks.md.
 */
const STONE: Rgb = [0.96, 0.86, 0.69], PALE: Rgb = [0.95, 0.88, 0.74], TRIM: Rgb = [0.9, 0.83, 0.7], BRONZE: Rgb = [0.15, 0.1, 0.06], STEEL: Rgb = [0.16, 0.15, 0.13], GLOBE: Rgb = [0.6, 0.56, 0.42];

/** The tower over the door, and the opening of tall windows in it. */
const TOWER: Block = [-0.5, 14, -13, 0], SLOT = [3.75, 9.75] as const;
const PYLON_TOP = 22, BODY_TOP = 19;
export const SYNAGOGUE_TOP = 27.6;
const TABLETS_TOP = 29;
const BODY: readonly Spot[] = [[-13.4, -1.2], [-2.6, -1.2], [-2.6, -6], [-0.5, -6], [-0.5, -13], [14, -13], [15.3, -15.4], [24, -15.6], [22.9, -31], [5.2, -47.7], [-0.4, -47], [-17.8, -27.8]];
/** Low walls and lamps before the front. */
const FORECOURT: readonly Block[] = [[-0.5, 14, -13, 0], [2.6, 10.9, 0, 2.6], [-6.5, -1.4, -1.2, 1.4]];
export const SYNAGOGUE_SOLID: readonly Block[] = [...FORECOURT, ...[8, 0.4, -7.2].map((at): Block => [at - 0.5, at + 0.5, 7.5, 8.5])];

export function buildGreatSynagogue(mason: Mason, groundAt: (along: number, out: number) => number, isFine: boolean): void {
  const floor = Math.min(...BODY.map(([a, b]) => groundAt(a, b)), groundAt(14, 0)) - 1;
  const slits = (length: number, sill: number, tall: number, step: number): Opening[] => {
    const count = Math.max(1, Math.floor((length - 4) / step));
    return Array.from({ length: count }, (_, i) => ({ at: length / 2 + (i - (count - 1) / 2) * step, sill, wide: 0.8, tall, deep: 0.5, hasSill: false }));
  };
  wallsAround(mason, "ashlar", STONE, BODY, floor, BODY_TOP, ({ from, to, length }) => {
    // The street side is closed stone. The windows of the other sides are an estimate.
    const isFront = Math.max(from[1], to[1]) > -14 || length < 7;
    return isFront ? [] : slits(length, 7, 9, 3.4);
  }, TRIM);
  mason.floor("trim", [0.78, 0.73, 0.63], BODY, BODY_TOP - 0.9);
  bandAround(mason, "trim", TRIM, BODY, [[0, BODY_TOP - 0.1], [0.06, BODY_TOP - 0.06], [0.06, BODY_TOP], [-0.35, BODY_TOP], [-0.35, BODY_TOP - 0.9]]);
  // The groove that runs under the top of the wing.
  mason.box("metal", STEEL, -13.3, -2.7, -1.2, -1.17, BODY_TOP - 2.5, BODY_TOP - 2.35);

  // The two pylons and the dark strips between them.
  const [s0, s1] = SLOT, [t0, t1, back, front] = TOWER;
  for (const [a0, a1] of [[t0, s0], [s1, t1]]) mason.prism("ashlar", PALE, rectangle([a0, a1, back, front]), floor, PYLON_TOP);
  mason.wall("trim", TRIM, [s0, front - 1.6], [s1, front - 1.6], [7, 9], floor, PYLON_TOP);
  // Behind the windows the tower is closed where it rises above the hall.
  mason.wall("ashlar", PALE, [s0, front - 1.9], [s1, front - 1.9], [7, -40], BODY_TOP - 2, PYLON_TOP);
  mason.floor("trim", [0.78, 0.73, 0.63], rectangle([s0, s1, back, front - 1.9]), BODY_TOP - 0.9);
  const wide = (s1 - s0) / 5;
  for (let i = 0; i < 5; i++) {
    const middle = s0 + wide * (i + 0.5), half = wide * 0.29;
    mason.face("lit", [1, 1, 1], [[middle - half, 5.9, front - 1.57], [middle + half, 5.9, front - 1.57], [middle + half, PYLON_TOP, front - 1.57], [middle - half, PYLON_TOP, front - 1.57]], [0, 0, 1]);
    if (isFine) for (let bar = 0; bar < 11; bar++) mason.box("metal", STEEL, middle - half, middle + half, front - 1.57, front - 1.5, 7 + bar * 1.4, 7.08 + bar * 1.4);
    if (i > 0) mason.box("trim", TRIM, s0 + wide * i - wide * 0.21, s0 + wide * i + wide * 0.21, front - 1.6, front - 0.5, 5.9, PYLON_TOP);
  }
  // The head of the tower hangs over the windows, and the two tablets hang on the head.
  const head: Block = [t0 + 1.2, t1 - 1.2, back + 1.5, front + 0.9];
  mason.box("ashlar", PALE, ...head, PYLON_TOP, SYNAGOGUE_TOP);
  mason.floor("trim", TRIM, rectangle(TOWER), PYLON_TOP + 0.02);
  for (const [a0, a1] of [[5.45, 6.69], [6.81, 8.05]]) mason.box("trim", PALE, a0, a1, front + 0.4, front + 1.9, 24.5, TABLETS_TOP);
  for (const at of [t0 + 0.3, t1 - 0.3]) mason.box("metal", STEEL, at - 0.03, at + 0.03, back + 1.6, front - 0.1, PYLON_TOP + 0.9, PYLON_TOP + 0.97);

  // The porch with its bronze doors.
  mason.wall("trim", PALE, [2.9, front + 2.4], [10.6, front + 2.4], [7, 9], floor, 5.9, [{ at: 3.85, sill: 0.15, wide: 4.6, tall: 4.5, deep: 0.9, fill: "dark", hasSill: false }], TRIM);
  for (const at of [2.9, 10.6]) mason.wall("trim", PALE, [at, front], [at, front + 2.4], [at < 5 ? -9 : 30, 1], floor, 5.9);
  mason.floor("trim", PALE, rectangle([2.9, 10.6, front - 1.6, front + 2.4]), 5.9);
  const rows = isFine ? 7 : 3, columns = isFine ? 10 : 4;
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const [w, h] = [4.6 / columns, 4.4 / rows], a = 4.45 + column * w, up = 0.2 + row * h;
    mason.box("metal", BRONZE, a + w * 0.14, a + w * 0.86, front + 1.5, front + 1.62, up + h * 0.14, up + h * 0.86);
  }
  for (const at of [1, 12.6]) mason.box("metal", BRONZE, at - 0.8, at + 0.8, front, front + 0.06, 0, 2.5);
  // A low wall with the memorial panel beside the door.
  mason.box("ashlar", PALE, -6.5, -1.4, -1.2, 1.4, floor, 4.3);
  mason.box("metal", STEEL, -4.4, -3.4, 1.4, 1.46, 2.4, 3.7);

  // Three posts that each carry clusters of lamps.
  for (const at of [8, 0.4, -7.2]) {
    const ground = groundAt(at, 8), middle: Spot = [at, 8];
    mason.box("trim", TRIM, at - 0.5, at + 0.5, 7.5, 8.5, ground - 0.4, ground + 0.8);
    mason.box("metal", STEEL, at - 0.1, at + 0.1, 7.9, 8.1, ground + 0.8, ground + 6.8);
    for (const level of [4.6, 5.3, 6, 6.7]) for (const [da, db] of level > 6.5 ? [[0, 0]] : [[-0.45, 0], [0.45, 0], [0, -0.45], [0, 0.45]]) {
      mason.turned("lit", GLOBE, [middle[0] + da, middle[1] + db], [[0, ground + level], [0.2, ground + level + 0.06], [0.22, ground + level + 0.3], [0, ground + level + 0.42]], isFine ? 8 : 5);
    }
  }
}
