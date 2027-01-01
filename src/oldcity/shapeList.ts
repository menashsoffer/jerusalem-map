// The contract between the map and whoever writes a part of the Old City: a part is a plain list of shapes, which draw.ts turns into stone.
export type Skin = "ashlar" | "rough" | "trim" | "metal" | "glass" | "lit" | "room" | "sheet" | "tiles";
export type Rgb = readonly [number, number, number]; // linear, 0..1
export type Spot = readonly [along: number, out: number];

export interface Opening {
  at: number; sill: number; wide: number; tall: number; // at = metres from `from` to the middle of the opening
  head?: "flat" | "round" | "pointed"; deep?: number;
  fill?: "window" | "dark" | "wood" | "stone" | "room" | "none"; // stone = blind niche, room = open shop, lit at night, none = a hole
  surround?: number; hasSill?: boolean; // width of a raised band of stone around it, and a stone sill
}

export type Shape =
  // upright wall; `outer` is any spot in front of its visible side; `top` may be a bent line [metres from `from`, up]
  | { kind: "wall"; skin: Skin; tint: Rgb; from: Spot; to: Spot; outer: Spot; bottom: number; top: number | readonly (readonly [number, number])[]; openings?: readonly Opening[] }
  // closed body over any outline, walls and flat roof. `under` draws its underside too, for what hangs over the heads of people
  | { kind: "prism"; skin: Skin; tint: Rgb; ring: readonly Spot[]; bottom: number; top: number; under?: boolean }
  | { kind: "box"; skin: Skin; tint: Rgb; along: readonly [number, number]; out: readonly [number, number]; bottom: number; top: number; under?: boolean }
  // body around an upright axis: profile = [radius, up] from below to above. sides 4..48
  | { kind: "turned"; skin: Skin; tint: Rgb; middle: Spot; profile: readonly (readonly [number, number])[]; sides: number; turn?: number }
  // upper side of a barrel vault, `half` wide to each side of the line
  | { kind: "vault"; skin: Skin; tint: Rgb; from: Spot; to: Spot; half: number; spring: number; rise: number; steps: number }
  // flat face with 3 or 4 corners [along, up, out]; `facing` points to its visible side
  | { kind: "face"; skin: Skin; tint: Rgb; corners: readonly (readonly [number, number, number])[]; facing: readonly [number, number, number] };

export interface Limits { triangles: number; along: readonly [number, number]; out: readonly [number, number]; up: readonly [number, number] }

const openingCost = (o: Opening): number => ((o.head ?? "flat") === "flat" ? 14 : 58);

export function trianglesOf(s: Shape): number {
  if (s.kind === "wall") return (typeof s.top === "number" ? 2 : s.top.length) + (s.openings ?? []).reduce((sum, o) => sum + openingCost(o), 0);
  if (s.kind === "prism") return s.ring.length * (s.under ? 4 : 3) - (s.under ? 4 : 2);
  if (s.kind === "box") return s.under ? 12 : 10;
  if (s.kind === "turned") return s.sides * s.profile.slice(1).reduce((sum, [r], i) => sum + (r < 0.001 || s.profile[i][0] < 0.001 ? 1 : 2), 0);
  if (s.kind === "vault") return s.steps * 2;
  return s.corners.length - 2;
}

/** Every corner that matters for the limits, as [along, up, out]. */
export function cornersOf(s: Shape): (readonly [number, number, number])[] {
  if (s.kind === "face") return [...s.corners];
  if (s.kind === "prism") return s.ring.flatMap(([a, o]) => [[a, s.bottom, o], [a, s.top, o]] as const);
  if (s.kind === "box") return s.along.flatMap((a) => s.out.flatMap((o) => [[a, s.bottom, o], [a, s.top, o]] as const));
  if (s.kind === "turned") return s.profile.flatMap(([r, up]) => [[s.middle[0] - r, up, s.middle[1] - r], [s.middle[0] + r, up, s.middle[1] + r]] as const);
  if (s.kind === "vault") {
    const size = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]), a = (-(s.to[1] - s.from[1]) / size) * s.half, o = ((s.to[0] - s.from[0]) / size) * s.half;
    return [s.from, s.to].flatMap((p) => [[p[0] - a, s.spring, p[1] - o], [p[0] + a, s.spring, p[1] + o], [p[0], s.spring + s.rise, p[1]]] as const);
  }
  const ups = typeof s.top === "number" ? [s.top] : s.top.map(([, up]) => up);
  return [s.from, s.to].flatMap((p) => [s.bottom, ...ups].map((up) => [p[0], up, p[1]] as const));
}

/** Gives an underside to every box and prism that begins higher than `above`, unless it begins inside another box. */
export const withUndersides = (shapes: readonly Shape[], above: number): Shape[] => shapes.map((s) => {
  if ((s.kind !== "box" && s.kind !== "prism") || s.bottom <= above) return s;
  const isBuried = s.kind === "box" && shapes.some((b) => b !== s && b.kind === "box" && b.bottom < s.bottom && b.top > s.bottom && b.along[0] <= s.along[0] && b.along[1] >= s.along[1] && b.out[0] <= s.out[0] && b.out[1] >= s.out[1]);
  return isBuried ? s : { ...s, under: true };
});

/** Returns the list of problems. Empty = passes. */
export function check(shapes: readonly Shape[], limits: Limits): string[] {
  const wrong: string[] = [], total = shapes.reduce((sum, s) => sum + trianglesOf(s), 0);
  if (total > limits.triangles) wrong.push(`${total} triangles, limit ${limits.triangles}`);
  shapes.forEach((s, i) => {
    const say = (text: string): void => void wrong.push(`#${i} ${s.kind}: ${text}`), corners = cornersOf(s);
    if (corners.some((c) => c.some((v) => !Number.isFinite(v)))) return say("a number is missing");
    if (s.tint.some((v) => !(v >= 0 && v <= 1))) say("tint outside 0..1");
    for (const [name, k, range] of [["along", 0, limits.along], ["up", 1, limits.up], ["out", 2, limits.out]] as const)
      if (corners.some((c) => c[k] < range[0] - 0.01 || c[k] > range[1] + 0.01)) say(`${name} outside ${range[0]}..${range[1]}`);
    if ((s.kind === "prism" || s.kind === "box") && s.top <= s.bottom) say("top is not above bottom");
    if (s.kind === "turned" && (s.sides < 4 || s.sides > 48 || s.profile.length < 2)) say("sides or profile");
    if (s.kind !== "wall") return;
    const length = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]), top = typeof s.top === "number" ? s.top : Math.max(...s.top.map(([, up]) => up)), open = s.openings ?? [];
    if (length < 0.05) say("wall without length");
    for (const o of open) if (o.at - o.wide / 2 < 0.02 || o.at + o.wide / 2 > length - 0.02 || o.sill < s.bottom || o.sill + o.tall > top - 0.02) say(`opening at ${o.at} leaves the wall`);
    open.forEach((a, m) => open.slice(m + 1).forEach((b) => { if (Math.abs(a.at - b.at) < (a.wide + b.wide) / 2 && a.sill < b.sill + b.tall && b.sill < a.sill + a.tall) say(`openings at ${a.at} and ${b.at} overlap`); }));
  });
  return wrong;
}
