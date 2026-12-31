import type { Block, Mason, Opening, Rgb, Spot } from "./mason";
import { bandAround, manySided, sidesOf } from "./shapes";

/**
 * The Dome of the Rock and the Dome of the Chain beside it. "Up" is measured from the upper platform.
 * The outline and the place of the dome are mapped. Heights were measured in open photos, see docs/landmarks.md.
 */
const MARBLE: Rgb = [0.93, 0.92, 0.9], VEINED: Rgb = [0.74, 0.76, 0.79], WHITE: Rgb = [1, 1, 1], DEEP: Rgb = [0.045, 0.1, 0.24], LEAD: Rgb = [0.36, 0.37, 0.38], BARS: Rgb = [0.72, 0.8, 0.8], GILT: Rgb = [1, 1, 1], DOOR: Rgb = [0.12, 0.16, 0.12];

/** Between two opposite sides of the outline. */
export const ROCK_WIDE = 49.3;
const MARBLE_TOP = 4.6, SCRIPT = [9.6, 10.8] as const, WALL_TOP = 12.2, ROOF_EDGE = 10.9, DRUM_FOOT = 13.6, DRUM_TOP = 21.6, DRUM_R = 11.2, BAYS = 7;
export const ROCK_TOP = 38;
const REACH = ROCK_WIDE / 2;
/** Two rectangles that together come close to the eight sides. */
export const ROCK_SOLID: readonly Block[] = [[-REACH, REACH, -REACH * 0.45, REACH * 0.45], [-REACH * 0.45, REACH * 0.45, -REACH, REACH], [-REACH * 0.72, REACH * 0.72, -REACH * 0.72, REACH * 0.72]];

const CENTRE: Spot = [0, 0];

export function buildDomeOfTheRock(mason: Mason, _: unknown, isFine: boolean, steps: number): void {
  const ring = manySided(CENTRE, ROCK_WIDE), sides = isFine ? 64 : 32;
  for (const { from, to, outer, length, index } of sidesOf(ring)) {
    const bay = length / (BAYS + 0.4), isDoor = index % 2 === 0, middle = (BAYS - 1) / 2;
    const step: Spot = [(to[0] - from[0]) / length, (to[1] - from[1]) / length], away: Spot = [(outer[0] - (from[0] + to[0]) / 2) / length, (outer[1] - (from[1] + to[1]) / 2) / length];
    const at = (along: number, out: number): Spot => [from[0] + step[0] * along + away[0] * out, from[1] + step[1] * along + away[1] * out];
    const centreOf = (i: number): number => length / 2 + (i - middle) * bay;
    const door: Opening[] = isDoor ? [{ at: length / 2, sill: 0.1, wide: 2.7, tall: 4.1, deep: 0.5, fill: "wood" }] : [];
    mason.wall("trim", MARBLE, from, to, outer, -0.6, MARBLE_TOP, door, MARBLE);
    // Slabs of veined marble, cut open and laid like a book.
    if (isFine) for (let i = 0; i < BAYS; i++) {
      for (const [shift, low, high, tint] of [[-0.25, 0.5, 2.3, VEINED], [0.25, 0.5, 2.3, VEINED], [-0.25, 2.6, 4.2, WHITE], [0.25, 2.6, 4.2, VEINED]] as const) {
        const along = centreOf(i) + shift * bay;
        if (isDoor && i === middle && low < 4.2) continue;
        mason.wall("trim", tint, at(along - bay * 0.2, 0.02), at(along + bay * 0.2, 0.02), outer, low, high);
      }
    }
    // Five of the seven arches hold windows. The outer two are blind.
    const windows = Array.from({ length: BAYS }, (_, i): Opening => ({
      at: centreOf(i), sill: MARBLE_TOP + 0.5, wide: bay * 0.62, tall: 3.8, head: "pointed", deep: i === 0 || i === BAYS - 1 ? 0.16 : 0.4, fill: i === 0 || i === BAYS - 1 ? "stone" : "window", bars: isFine && i > 0 && i < BAYS - 1 ? BARS : null, hasSill: false, surround: 0.16,
    }));
    mason.wall("tilework", WHITE, from, to, outer, MARBLE_TOP, SCRIPT[0], windows, MARBLE);
    mason.wall("tilework", WHITE, from, to, outer, SCRIPT[1], WALL_TOP);
    script(mason, at, length, outer, SCRIPT[0], SCRIPT[1], isFine);
    mason.wall("tilework", [0.8, 0.8, 0.8], at(0, -0.9), at(length, -0.9), CENTRE, ROOF_EDGE - 0.4, WALL_TOP);
    if (isDoor) porch(mason, at, length / 2, outer, isFine);
  }
  bandAround(mason, "trim", MARBLE, ring, [[0, MARBLE_TOP - 0.12], [0.14, MARBLE_TOP - 0.06], [0.14, MARBLE_TOP + 0.12], [0, MARBLE_TOP + 0.16]]);
  bandAround(mason, "trim", MARBLE, ring, [[0, WALL_TOP - 0.05], [0.12, WALL_TOP], [0.12, WALL_TOP + 0.2], [-0.95, WALL_TOP + 0.2]]);
  bandAround(mason, "trim", VEINED, ring, [[0.35, -0.6], [0.35, 0.22], [0, 0.3]]);
  mason.turned("metal", LEAD, CENTRE, [[(REACH - 0.6) / Math.cos(Math.PI / 8), ROOF_EDGE], [DRUM_R + 0.4, DRUM_FOOT]], 8, false, Math.PI / 8);

  // The drum: sixteen windows, with solid pieces between each four.
  const drum = manySided(CENTRE, DRUM_R * 2, 20);
  for (const { from, to, outer, length, index } of sidesOf(drum)) {
    const isWindow = index % 5 !== 2;
    mason.wall("tilework", isWindow ? WHITE : [0.82, 0.9, 1], from, to, outer, DRUM_FOOT - 1.5, DRUM_TOP - 1.3, [{ at: length / 2, sill: DRUM_FOOT + 1.5, wide: length * 0.5, tall: 3.4, head: "round", deep: isWindow ? 0.35 : 0.14, fill: isWindow ? "window" : "stone", hasSill: false, bars: isFine && isWindow ? BARS : null, surround: 0.14 }], MARBLE);
    mason.wall("metal", DEEP, from, to, outer, DRUM_TOP - 1.3, DRUM_TOP);
    if (isFine) mason.wall("trim", WHITE, shifted(from, 1.004), shifted(to, 1.004), outer, DRUM_TOP - 0.75, DRUM_TOP - 0.58);
  }
  bandAround(mason, "trim", MARBLE, drum, [[0, DRUM_TOP - 1.42], [0.1, DRUM_TOP - 1.36], [0, DRUM_TOP - 1.28]]);
  mason.turned("gold", GILT, CENTRE, [[DRUM_R - 0.1, DRUM_TOP - 0.05], [DRUM_R + 0.35, DRUM_TOP + 0.1], [DRUM_R + 0.35, DRUM_TOP + 0.5], [DRUM_R - 0.35, DRUM_TOP + 0.6]], sides);
  // A little fuller than half a ball, and drawn up to a soft point.
  const rows = isFine ? 26 : 13, shell = Array.from({ length: rows + 1 }, (_, i): [number, number] => {
    const angle = -0.22 + (i / rows) * (Math.PI / 2 + 0.22), lift = Math.max(0, Math.sin(angle));
    return [Math.max(0, Math.cos(angle) * 10.95 * (1 - 0.05 * lift ** 3)), DRUM_TOP + 2.7 + Math.sin(angle) * 9.2 + lift ** 6 * 0.5];
  });
  shell[rows][0] = 0;
  mason.turned("gold", GILT, CENTRE, shell, sides);
  const crown = DRUM_TOP + 12.3;
  mason.turned("gold", GILT, CENTRE, [[0.9, crown - 0.15], [0.35, crown + 0.35], [0.2, crown + 0.8], [0.62, crown + 1.25], [0.2, crown + 1.7], [0.14, crown + 2], [0.42, crown + 2.3], [0.1, crown + 2.6], [0.07, crown + 3]], isFine ? 14 : 8);
  crescent(mason, CENTRE, crown + 3.5, 0.62, isFine ? 20 : 12);
  void steps;
}

const shifted = ([a, b]: Spot, by: number): Spot => [a * by, b * by];

/** A band of white letters on dark blue. The strokes are only a pattern and spell nothing. */
function script(mason: Mason, at: (along: number, out: number) => Spot, length: number, outer: Spot, low: number, high: number, isFine: boolean): void {
  mason.wall("metal", DEEP, at(0, 0), at(length, 0), outer, low, high);
  for (const up of [low + 0.05, high - 0.13]) mason.wall("trim", WHITE, at(0, 0.02), at(length, 0.02), outer, up, up + 0.08);
  if (!isFine) return;
  const count = Math.floor(length / 0.52);
  for (let i = 0; i < count; i++) {
    const along = 0.35 + (i * (length - 0.7)) / count, tall = [0.62, 0.3, 0.5, 0.7, 0.24][(i * 7) % 5];
    mason.wall("trim", WHITE, at(along, 0.02), at(along + 0.09, 0.02), outer, low + 0.28, low + 0.28 + tall);
    if (i % 3) mason.wall("trim", WHITE, at(along, 0.02), at(along + 0.42, 0.02), outer, low + 0.26, low + 0.36);
  }
}

/** The porch in front of a door: a barrel vault in the middle, a flat roof on columns to both sides. */
function porch(mason: Mason, at: (along: number, out: number) => Spot, middle: number, outer: Spot, isFine: boolean): void {
  const half = 7.4, out = 3.1, roof = 4.9, arch = 1.9;
  const columns = [-half, -half + 1.9, -3.8, -arch, arch, 3.8, half - 1.9, half];
  for (const shift of columns) {
    const spot = at(middle + shift, out - 0.35);
    mason.turned("trim", VEINED, spot, [[0.34, 0], [0.34, 0.2], [0.21, 0.35], [0.19, 3.2], [0.33, 3.65], [0.33, 3.85]], isFine ? 10 : 6);
  }
  for (const [from, to] of [[-half - 0.3, -arch - 0.2], [arch + 0.2, half + 0.3]]) {
    const ring = [at(middle + from, 0), at(middle + to, 0), at(middle + to, out), at(middle + from, out)];
    mason.prism("trim", MARBLE, ring, 3.85, roof, { skin: "metal", tint: LEAD });
    mason.floor("trim", VEINED, ring, 3.85, false);
  }
  const front = [at(middle - arch - 0.35, out + 0.12), at(middle + arch + 0.35, out + 0.12)] as const;
  mason.wall("tilework", WHITE, front[0], front[1], outer, 3.6, 7.1, [{ at: arch + 0.35, sill: 3.6, wide: arch * 2, tall: 2.4, head: "round", deep: 0.4, fill: "none", surround: 0.2 }], MARBLE);
  mason.wall("trim", MARBLE, at(middle - arch - 0.35, 0), front[0], at(middle - 9, out), 3.6, 6.2);
  mason.wall("trim", MARBLE, at(middle + arch + 0.35, 0), front[1], at(middle + 9, out), 3.6, 6.2);
  mason.vault("metal", LEAD, at(middle, 0), at(middle, out + 0.1), arch + 0.35, 6.1, 1.05);
  mason.wall("metal", DOOR, at(middle - 1.2, 0.03), at(middle + 1.2, 0.03), outer, 0.1, 4);
}

/** A ring that is almost closed at its top, like the one on the dome. */
export function crescent(mason: Mason, [a, b]: Spot, up: number, radius: number, pieces: number): void {
  const edge = (i: number): { outer: [number, number]; inner: [number, number] } => {
    const angle = Math.PI / 2 + 0.22 + (i / pieces) * (Math.PI * 2 - 0.44), thick = 0.05 + 0.13 * (1 - Math.cos((i / pieces) * Math.PI * 2)) / 2;
    return { outer: [Math.cos(angle) * radius, Math.sin(angle) * radius], inner: [Math.cos(angle) * (radius - thick), Math.sin(angle) * (radius - thick)] };
  };
  for (let i = 0; i < pieces; i++) {
    const [p, q] = [edge(i), edge(i + 1)];
    for (const side of [-1, 1]) mason.face("gold", GILT, [p.outer, q.outer, q.inner, p.inner].map(([x, y]) => [a + x, up + y, b + side * 0.05] as const), [0, 0, side]);
    const [x, y] = [(p.outer[0] + q.outer[0]) / 2, (p.outer[1] + q.outer[1]) / 2];
    mason.face("gold", GILT, [[a + p.outer[0], up + p.outer[1], b - 0.05], [a + q.outer[0], up + q.outer[1], b - 0.05], [a + q.outer[0], up + q.outer[1], b + 0.05], [a + p.outer[0], up + p.outer[1], b + 0.05]], [x, y, 0]);
  }
}

/** The small open pavilion east of the great dome: eleven columns around six, under a dome of lead. `level` is the platform. */
export function buildDomeOfTheChain(mason: Mason, middle: Spot, level: number, isFine: boolean): void {
  const outer = manySided(middle, 13.6, 11), inner = manySided(middle, 6.4, 6), sides = isFine ? 28 : 14;
  mason.prism("trim", MARBLE, manySided(middle, 14.6, 11), level - 0.3, level + 0.18);
  for (const [ring, spring, top] of [[outer, 2.9, 5], [inner, 3.4, 6.9]] as const) {
    for (const { from, to, outer: front, length } of sidesOf(ring)) {
      mason.wall(ring === outer ? "trim" : "tilework", ring === outer ? MARBLE : WHITE, from, to, front, level + spring, level + top, [{ at: length / 2, sill: level + spring, wide: length * 0.8, tall: Math.min(1.7, length * 0.45), head: "round", deep: 0.35, fill: "none" }], MARBLE);
      mason.wall("trim", MARBLE, shiftedFrom(from, middle, 0.95), shiftedFrom(to, middle, 0.95), middle, level + spring, level + top, [{ at: length * 0.475, sill: level + spring, wide: length * 0.76, tall: Math.min(1.7, length * 0.45), head: "round", deep: 0.05, fill: "none" }], MARBLE);
      mason.turned("trim", VEINED, from, [[0.26, level + 0.1], [0.26, level + 0.3], [0.16, level + 0.4], [0.15, level + spring - 0.4], [0.27, level + spring]], isFine ? 8 : 5);
    }
  }
  mason.turned("metal", LEAD, middle, [[7.35, level + 4.95], [7.35, level + 5.1], [3.4, level + 5.9]], 11, false, Math.PI / 2 - Math.PI / 11);
  mason.turned("metal", LEAD, middle, [[3.6, level + 6.85], [3.65, level + 7.05], [3.35, level + 7.2]], sides);
  mason.dome("metal", LEAD, middle, level + 7.1, 3.35, 3.2);
  mason.turned("gold", GILT, middle, [[0.2, level + 10.2], [0.08, level + 10.5], [0.18, level + 10.8], [0.04, level + 11.1], [0.03, level + 11.5]], 6);
}

const shiftedFrom = ([a, b]: Spot, [ma, mb]: Spot, by: number): Spot => [ma + (a - ma) * by, mb + (b - mb) * by];
