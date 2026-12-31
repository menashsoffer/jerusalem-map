import type { Mason, Rgb, Spot } from "./mason";
import { between, inward, lengthOf, move } from "./oldCityGround";
import type { MountPlan } from "./templeMount";

/**
 * The Western Wall above its plaza, stone by stone, in city coordinates. The line is mapped.
 * 28 courses are open to view: seven of Herod's time, four above them of the Umayyad period, and small stones on top. See docs/landmarks.md for sources and for what is an estimate.
 */
const JOINT: Rgb = [0.42, 0.37, 0.29], CAPER: Rgb = [0.16, 0.21, 0.09], WOOD: Rgb = [0.27, 0.18, 0.1], ROOF: Rgb = [0.4, 0.3, 0.2], SCREEN: Rgb = [0.86, 0.84, 0.78], DARK: Rgb = [0.1, 0.09, 0.08];
export const WALL_ABOVE_PLAZA_M = 19;

interface Course { bottom: number; top: number; block: readonly [number, number]; margin: number; light: number }
/** Heights of the courses from the plaza up. Only their number and the 19 metres have a source. */
export function courses(): readonly Course[] {
  const heights = [...Array.from({ length: 7 }, () => 1.09), ...Array.from({ length: 4 }, () => 0.78), ...Array.from({ length: 17 }, () => 0)], left = WALL_ABOVE_PLAZA_M - heights.reduce((sum, height) => sum + height, 0);
  let bottom = 0;
  return heights.map((height, i): Course => {
    const course: Course = { bottom, top: bottom + (height || left / 17), block: i < 7 ? [1.2, 3.8] : i < 11 ? [0.85, 1.9] : [0.35, 0.95], margin: i < 7 ? 0.09 : 0, light: i < 7 ? 0.95 : i < 11 ? 0.9 : 0.86 };
    bottom = course.top;
    return course;
  });
}

export function buildWesternWall(mason: Mason, { prayer, plaza, mount }: MountPlan, random: () => number, isFine: boolean): void {
  const foot = plaza.level, bends = prayer.slice(1, -1).map((_, i) => prayer.slice(1, i + 2).reduce((sum, b, k) => sum + lengthOf(prayer[k], b), 0)), total = prayer.slice(1).reduce((sum, b, i) => sum + lengthOf(prayer[i], b), 0);
  /** A spot on the face, by metres from its northern end, and metres in front of it. */
  const at = (metres: number, out: number): Spot => {
    let left = metres;
    for (let i = 0; i + 1 < prayer.length; i++) {
      const length = lengthOf(prayer[i], prayer[i + 1]);
      if (left <= length || i + 2 === prayer.length) return move(between(prayer[i], prayer[i + 1], left / length), inward(prayer[i], prayer[i + 1]), -out);
      left -= length;
    }
    return prayer[0];
  };
  const out = at(total / 2, 30);
  for (let i = 0; i + 1 < prayer.length; i++) {
    const [a, b] = [prayer[i], prayer[i + 1]], into = inward(a, b), top = foot + WALL_ABOVE_PLAZA_M, deep: Spot[] = [a, b, move(b, into, 1.6), move(a, into, 1.6)];
    mason.wall("trim", JOINT, a, b, out, foot - 1, top);
    mason.wall("rampart", [0.93, 0.84, 0.68], deep[3], deep[2], move(deep[3], into, 9), mount.level - 0.3, top);
    mason.floor("trim", [0.82, 0.74, 0.6], deep, top);
  }
  courses().forEach(({ bottom, top, block, margin, light }, row) => {
    for (let from = 0; from < total - 0.05;) {
      let to = Math.min(total, from + block[0] + random() * (block[1] - block[0]) * (0.5 + random() * 0.5));
      // No stone lies across a bend of the wall.
      const end = bends.find((bend) => bend > from + 0.01) ?? total;
      if (end - to < block[0] * 0.6) to = end;
      const gap = row < 7 ? 0.018 : 0.025, stand = 0.03 + random() * (row < 11 ? 0.05 : 0.07), shade = light * (0.78 + random() * 0.27), warm = random() * 0.07;
      const tint: Rgb = [shade, shade * (0.93 - warm * 0.4), shade * (0.8 - warm)];
      const corner = (along: number, up: number, away: number): readonly [number, number, number] => { const [x, z] = at(along, away); return [x, foot + up, z]; };
      const [l, r, b, t] = [from + gap, to - gap, bottom + gap, top - gap], [nx, nz] = [at(from, 1)[0] - at(from, 0)[0], at(from, 1)[1] - at(from, 0)[1]];
      if (margin && isFine) {
        // A smooth border around a face that stands out a little.
        const [li, ri, bi, ti] = [l + margin, r - margin, b + margin, t - margin], low = stand * 0.4;
        for (const [p, q, p2, q2] of [[[l, b], [r, b], [li, bi], [ri, bi]], [[l, t], [r, t], [li, ti], [ri, ti]], [[l, b], [l, t], [li, bi], [li, ti]], [[r, b], [r, t], [ri, bi], [ri, ti]]]) {
          mason.face("trim", [tint[0] * 0.93, tint[1] * 0.93, tint[2] * 0.93], [corner(p[0], p[1], low), corner(q[0], q[1], low), corner(q2[0], q2[1], low), corner(p2[0], p2[1], low)], [nx, 0, nz]);
        }
        mason.face("rough", tint, [corner(li, bi, stand), corner(ri, bi, stand), corner(ri, ti, stand), corner(li, ti, stand)], [nx, 0, nz]);
      } else mason.face("rough", tint, [corner(l, b, stand), corner(r, b, stand), corner(r, t, stand), corner(l, t, stand)], [nx, 0, nz]);
      if (isFine) for (const [p, q, up] of [[[l, t], [r, t], 1], [[l, b], [r, b], -1]] as const) mason.face("trim", tint, [corner(p[0], p[1], 0), corner(q[0], q[1], 0), corner(q[0], q[1], stand), corner(p[0], p[1], stand)], [0, up, 0]);
      from = to;
    }
  });
  // Caper bushes grow out of the joints, mostly above the large stones.
  for (let i = 0; i < 16; i++) {
    const along = 3 + random() * (total - 6), up = 6.6 + random() * 9, size = 0.35 + random() * 0.55, [x, z] = at(along, 0.12);
    for (let k = 0; k < (isFine ? 4 : 2); k++) {
      const across = (random() - 0.5) * size, [ax, az] = at(along + across, 0.15 + random() * 0.2), low = foot + up - random() * size;
      mason.turned("trim", [CAPER[0] * (0.8 + random() * 0.6), CAPER[1] * (0.8 + random() * 0.5), CAPER[2]], [ax, az], [[0.02, low - size * 0.5], [size * 0.45, low - size * 0.15], [size * 0.32, low + size * 0.2], [0, low + size * 0.35]], 6, false);
    }
    void x; void z;
  }
  // The screen between the men's side in the north and the smaller women's side in the south stands on a mapped fence.
  const split = bends[0] ?? total * 0.63;
  screen(mason, move(SCREEN_LINE[0], [-0.986, 0.165], 0.3), SCREEN_LINE[1], foot, 2.1);
  for (let i = 0; i < (isFine ? 16 : 8); i++) {
    // Small stands for prayer books.
    const along = 2.5 + ((total - 5) * i) / (isFine ? 16 : 8), away = 2.2 + random() * 9, [x, z] = at(along, away);
    if (Math.abs(along - split) > 1) mason.box("metal", WOOD, x - 0.3, x + 0.3, z - 0.24, z + 0.24, foot + 0.02, foot + 1.02);
  }
}

function screen(mason: Mason, from: Spot, to: Spot, foot: number, tall: number): void {
  const length = lengthOf(from, to), into = inward(from, to), count = Math.round(length / 2.4), thick = 0.08;
  const ring = [move(from, into, thick), move(to, into, thick), move(to, into, -thick), move(from, into, -thick)];
  mason.prism("trim", SCREEN, ring, foot + 0.08, foot + tall);
  for (let i = 0; i <= count; i++) {
    const [x, z] = between(from, to, i / count);
    mason.box("metal", DARK, x - 0.05, x + 0.05, z - 0.05, z + 0.05, foot, foot + tall + 0.08);
  }
}

const SCREEN_LINE: readonly Spot[] = [[1650.6, 707.8], [1616.5, 713.5]];

/** The line of the covered wooden bridge up to the Mughrabi Gate. Drawn from photos, so its course is an estimate. */
const BRIDGE: readonly Spot[] = [[1619, 796], [1634, 772], [1645, 752], [1655.5, 734.5]];
export function buildBridge(mason: Mason, { plaza, mount }: MountPlan, isFine: boolean): void {
  const total = BRIDGE.slice(1).reduce((sum, b, i) => sum + lengthOf(BRIDGE[i], b), 0), low = plaza.level + 0.4, high = mount.level + 0.1, half = 1.6;
  let done = 0;
  for (let i = 0; i + 1 < BRIDGE.length; i++) {
    const [a, b] = [BRIDGE[i], BRIDGE[i + 1]], length = lengthOf(a, b), side = inward(a, b), [ua, ub] = [low + ((high - low) * done) / total, low + ((high - low) * (done + length)) / total];
    const p = (end: Spot, up: number, across: number): readonly [number, number, number] => [end[0] + side[0] * across, up, end[1] + side[1] * across];
    for (const across of [-half, half]) {
      const facing = [side[0] * Math.sign(across), 0, side[1] * Math.sign(across)] as const, sides = [facing, [-facing[0], 0, -facing[2]] as const];
      for (const way of sides) {
        mason.face("metal", WOOD, [p(a, ua - 0.5, across), p(b, ub - 0.5, across), p(b, ub + 1.1, across), p(a, ua + 1.1, across)], way);
        mason.face("metal", WOOD, [p(a, ua + 2.25, across), p(b, ub + 2.25, across), p(b, ub + 2.6, across), p(a, ua + 2.6, across)], way);
      }
    }
    for (const up of [0, 2.6]) for (const way of [1, -1]) mason.face("metal", up ? ROOF : WOOD, [p(a, ua + up, -half - 0.1), p(b, ub + up, -half - 0.1), p(b, ub + up, half + 0.1), p(a, ua + up, half + 0.1)], [0, way, 0]);
    const posts = Math.round(length / (isFine ? 2.6 : 5));
    for (let k = 0; k < posts; k++) {
      const spot = between(a, b, k / posts), up = ua + ((ub - ua) * k) / posts;
      for (const across of [-half, half]) {
        const [x, z] = move(spot, side, across);
        mason.box("metal", DARK, x - 0.09, x + 0.09, z - 0.09, z + 0.09, plaza.level - 0.3, up + 2.6);
      }
    }
    done += length;
  }
}
