// Looks at a list of shapes from 17 sides, or 25 with the ones from below, on a grid of half a metre, and says where one sees into it. Used by the tests only.
import { cornersOf, type Shape, type Spot } from "./shapeList";
type V3 = readonly [number, number, number]; // [along, up, out]
interface Tri { of: number; a: V3; b: V3; c: V3; n: V3; isBoth: boolean; clip?: readonly Spot[] }
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const isIn = (ring: readonly Spot[], a: number, o: number): boolean => ring.reduce((is, [a1, o1], i) => { const [a2, o2] = ring[(i + 1) % ring.length]; return o1 > o !== o2 > o && a < ((a2 - a1) * (o - o1)) / (o2 - o1) + a1 ? !is : is; }, false);

function trianglesFor(s: Shape, of: number): Tri[] {
  const out: Tri[] = [], add = (corners: readonly V3[], n: V3, isBoth = false): void => { for (let i = 2; i < corners.length; i++) out.push({ of, a: corners[0], b: corners[i - 1], c: corners[i], n, isBoth }); };
  const upright = (p: Spot, q: Spot, n: V3, low: number, line: readonly (readonly [number, number])[]): void => {
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]), at = (m: number, up: number): V3 => [p[0] + ((q[0] - p[0]) * m) / long, up, p[1] + ((q[1] - p[1]) * m) / long];
    for (let i = 1; i < line.length; i++) add([at(line[i - 1][0], low), at(line[i][0], low), at(...line[i]), at(...line[i - 1])], n);
  };
  if (s.kind === "wall") {
    const [da, dout] = [s.to[0] - s.from[0], s.to[1] - s.from[1]], side = Math.sign(-dout * (s.outer[0] - s.from[0]) + da * (s.outer[1] - s.from[1]));
    upright(s.from, s.to, [-dout * side, 0, da * side], s.bottom, typeof s.top === "number" ? [[0, s.top], [Math.hypot(da, dout), s.top]] : s.top);
  } else if (s.kind === "face") add(s.corners, s.facing);
  else if (s.kind === "turned") {
    for (let i = 0; i < s.sides; i++) for (let k = 1; k < s.profile.length; k++) {
      const [r0, u0] = s.profile[k - 1], [r1, u1] = s.profile[k], [x, y] = [i, i + 1].map((j) => (s.turn ?? 0) + (j * 2 * Math.PI) / s.sides), m = (x + y) / 2;
      const at = (r: number, up: number, angle: number): V3 => [s.middle[0] + r * Math.cos(angle), up, s.middle[1] + r * Math.sin(angle)];
      add([at(r0, u0, x), at(r0, u0, y), at(r1, u1, y), at(r1, u1, x)], [(u1 - u0) * Math.cos(m), r0 - r1, (u1 - u0) * Math.sin(m)]);
    }
  } else if (s.kind === "vault") {
    const [da, dout] = [s.to[0] - s.from[0], s.to[1] - s.from[1]], long = Math.hypot(da, dout), at = (p: Spot, k: number): V3 => { const w = (k / s.steps) * Math.PI; return [p[0] - (dout / long) * s.half * Math.cos(w), s.spring + s.rise * Math.sin(w), p[1] + (da / long) * s.half * Math.cos(w)]; };
    for (let k = 0; k < s.steps; k++) add([at(s.from, k), at(s.to, k), at(s.to, k + 1), at(s.from, k + 1)], [0, 1, 0], true);
  } else {
    const ring: readonly Spot[] = s.kind === "prism" ? s.ring : [[s.along[0], s.out[0]], [s.along[1], s.out[0]], [s.along[1], s.out[1]], [s.along[0], s.out[1]]];
    const turn = Math.sign(ring.reduce((sum, [a, o], i) => { const [b, p] = ring[(i + 1) % ring.length]; return sum + a * p - b * o; }, 0));
    ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; upright(p, q, [(q[1] - p[1]) * turn, 0, (p[0] - q[0]) * turn], s.bottom, [[0, s.top], [Math.hypot(q[0] - p[0], q[1] - p[1]), s.top]]); });
    // The top: two large triangles, cut along the outline where a picture point falls on them.
    const as = ring.map(([a]) => a), os = ring.map(([, o]) => o), [a0, a1, o0, o1] = [Math.min(...as), Math.max(...as), Math.min(...os), Math.max(...os)];
    for (const [up, way] of s.under ? [[s.top, 1], [s.bottom, -1]] as const : [[s.top, 1]] as const)
      for (const [b, c] of [[[a1, up, o0], [a1, up, o1]], [[a1, up, o1], [a0, up, o1]]] as const) out.push({ of, a: [a0, up, o0], b, c, n: [0, way, 0], isBoth: false, clip: ring });
  }
  return out;
}

const CELL = 0.5;
/** Places where one looks into the building, spots of the outline without a roof, and windows hidden behind another shape. Empty = passes. */
export function lookAround(shapes: readonly Shape[], outline: readonly Spot[], ground?: number): string[] {
  const wrong: string[] = [], all = shapes.flatMap(trianglesFor), views: V3[] = [[0, -1, 0]];
  for (const down of ground === undefined ? [0.05, 0.7] : [-0.5, 0.05, 0.7]) for (let i = 0; i < 8; i++) views.push([Math.cos((i * Math.PI) / 4 + 0.03), -down, Math.sin((i * Math.PI) / 4 + 0.03)]);
  // Looking up, one stands on the ground: a sheet under the whole building hides what is above it, and what is below it does not count.
  const corners = shapes.flatMap(cornersOf), [a0, a1, o0, o1] = [0, 2].flatMap((k) => [Math.min(...corners.map((c) => c[k])), Math.max(...corners.map((c) => c[k]))]), level = ground ?? 0;
  const sheet = ([[[a1, level, o0], [a1, level, o1]], [[a1, level, o1], [a0, level, o1]]] as const).map(([b, c]): Tri => ({ of: -1, a: [a0, level, o0], b, c, n: [0, -1, 0], isBoth: true }));
  views.forEach((raw) => {
    const size = Math.hypot(...raw), view: V3 = [raw[0] / size, raw[1] / size, raw[2] / size], u: V3 = Math.abs(view[1]) > 0.99 ? [1, 0, 0] : [-view[2] / Math.hypot(view[0], view[2]), 0, view[0] / Math.hypot(view[0], view[2])], v = cross(u, view);
    const near = new Map<string, { depth: number; isFront: boolean; of: number; at: V3 }>();
    for (const { of, a, b, c, n, isBoth, clip } of raw[1] > 0 ? [...all, ...sheet] : all) {
      const [p, q, r] = [a, b, c].map((corner) => [dot(corner, u), dot(corner, v), dot(corner, view)]), area = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
      if (Math.abs(area) < 1e-9) continue;
      for (let i = Math.ceil(Math.min(p[0], q[0], r[0]) / CELL); i * CELL <= Math.max(p[0], q[0], r[0]); i++) for (let j = Math.ceil(Math.min(p[1], q[1], r[1]) / CELL); j * CELL <= Math.max(p[1], q[1], r[1]); j++) {
        const x = i * CELL, y = j * CELL, k = ((x - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (y - p[1])) / area, m = ((q[0] - p[0]) * (y - p[1]) - (x - p[0]) * (q[1] - p[1])) / area;
        if (k < -1e-6 || m < -1e-6 || k + m > 1 + 1e-6) continue;
        const depth = p[2] + k * (q[2] - p[2]) + m * (r[2] - p[2]);
        if (clip && !isIn(clip, u[0] * x + v[0] * y + view[0] * depth, u[2] * x + v[2] * y + view[2] * depth)) continue;
        if (raw[1] > 0 && v[1] * y + view[1] * depth < level - 0.01) continue;
        const key = `${i}/${j}`, was = near.get(key), isFront = isBoth || dot(n, view) < 0;
        if (!was || depth < was.depth - 0.03 || (depth < was.depth + 0.03 && isFront && !was.isFront)) near.set(key, { depth, isFront, of, at: [0, 1, 2].map((w) => u[w] * x + v[w] * y + view[w] * depth) as unknown as V3 });
      }
    }
    const seen = new Map<number, V3[]>();
    for (const { isFront, of, at } of near.values()) {
      if (isFront) continue;
      seen.set(of, [...(seen.get(of) ?? []), at]);
    }
    for (const [of, spots] of seen) if (spots.length > 2) wrong.push(`looking ${view.map((x) => x.toFixed(1))}: one sees the back of #${of} ${shapes[of].kind} at along ${spots[0][0].toFixed(1)}, up ${spots[0][1].toFixed(1)}, out ${spots[0][2].toFixed(1)}, about ${(spots.length * CELL * CELL).toFixed(1)} m2`);
    if (view[1] > -0.99) return;
    let bare = 0, spot = "";
    for (let a = Math.min(...outline.map((s) => s[0])); a < Math.max(...outline.map((s) => s[0])); a += CELL) for (let o = Math.min(...outline.map((s) => s[1])); o < Math.max(...outline.map((s) => s[1])); o += CELL) {
      if (![[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].every(([p, q]) => isIn(outline, a + p, o + q))) continue;
      if (![0, 1].some((i) => [0, 1].some((j) => near.has(`${Math.floor(dot([a, 0, o], u) / CELL) + i}/${Math.floor(dot([a, 0, o], v) / CELL) + j}`)))) { bare++; spot = `along ${a.toFixed(1)}, out ${o.toFixed(1)}`; }
    }
    if (bare > 10) wrong.push(`no roof over ${(bare * CELL * CELL).toFixed(1)} m2 of the outline, for example at ${spot}`);
  });
  shapes.forEach((s, i) => {
    if (s.kind !== "wall") return;
    const long = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]), way: Spot = [(s.to[0] - s.from[0]) / long, (s.to[1] - s.from[1]) / long], gap = -way[1] * (s.outer[0] - s.from[0]) + way[0] * (s.outer[1] - s.from[1]), n: V3 = [-way[1] * Math.sign(gap), 0, way[0] * Math.sign(gap)];
    if (Math.abs(gap) < 0.05) wrong.push(`#${i} wall: outer lies on the line of the wall. It is a spot in front of it, not a direction`);
    for (const o of s.openings ?? []) {
      if (o.fill === "none" || o.fill === "stone") continue;
      const from: V3 = [s.from[0] + way[0] * o.at + n[0] * 0.3, o.sill + o.tall * 0.45, s.from[1] + way[1] * o.at + n[2] * 0.3], by = all.find((t) => {
        const down = -dot(t.n, n); if (t.of === i || Math.abs(down) < 1e-6) return false;
        const far = dot(sub(t.a, from), t.n) / down; if (far < 0 || far > 0.3 + (o.deep ?? 0.26) - 0.01) return false;
        const hit: V3 = [from[0] - n[0] * far, from[1], from[2] - n[2] * far], sides = [[t.a, t.b], [t.b, t.c], [t.c, t.a]].map(([p, q]) => dot(cross(sub(q, p), sub(hit, p)), t.n)); return sides.every((x) => x >= -1e-9) || sides.every((x) => x <= 1e-9);
      });
      if (by) wrong.push(`#${i} wall: the opening at ${o.at.toFixed(1)}, sill ${o.sill.toFixed(1)}, is hidden behind #${by.of} ${shapes[by.of].kind}`);
    }
  });
  return wrong;
}
export const topOf = (shapes: readonly Shape[]): number => Math.max(...shapes.flatMap((s) => cornersOf(s).map(([, up]) => up)));

/** The highest point of the building over one spot of the plan. */
export const heightAt = (shapes: readonly Shape[], [a, o]: Spot): number => Math.max(-99, ...shapes.flatMap(trianglesFor).flatMap(({ a: p, b: q, c: r, clip }) => {
  const area = (q[0] - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (q[2] - p[2]), k = ((a - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (o - p[2])) / area, m = ((q[0] - p[0]) * (o - p[2]) - (a - p[0]) * (q[2] - p[2])) / area;
  return Math.abs(area) > 1e-9 && k >= -1e-6 && m >= -1e-6 && k + m <= 1 + 1e-6 && (!clip || isIn(clip, a, o)) ? [p[1] + k * (q[1] - p[1]) + m * (r[1] - p[1])] : [];
}));

export interface Spec {
  outline: readonly Spot[]; along: readonly [number, number]; out: readonly [number, number]; up: readonly [number, number]; triangles: { low: number; high: number };
  /** Level to look up from, for gaps under its eaves: the lowest ground around it. At Notre Dame, on a steep slope, it is the courtyard. */
  ground: number;
  top: readonly [number, number]; openings: number; heights: readonly (readonly [what: string, spot: Spot, from: number, to: number])[];
}
