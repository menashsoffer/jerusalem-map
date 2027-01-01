// notreDame.ts: Notre Dame of Jerusalem Center, opposite the New Gate. Gemini wrote it for this map, and Claude fitted
// the front, the chapel and the southern end to the photographs.
// Axes: `along` runs about north east into the courtyard, `out` about south east towards HaTsanhanim Road,
// up is metres above the courtyard. The road is up to 5 m lower, so the southern wing starts at -7 m.
// Sources: the plan outline and its five storeys are mapped (OpenStreetMap, read 2026-12-31).
// The statue is 6 m high and was placed in 1904: notredamecenter.org/history (read 2026-12-31).
// Heights, windows, towers and the chapel are estimates, measured against the statue in photographs on Wikimedia
// Commons, looked at and not copied: "Jerusalem NotreDamCenter 9175.jpg", "Notre Dame of Jerusalem Center.jpg",
// "Jerusalem Notre Dame de France.jpg" and "WikiAir IL-13-06 024 - Jerusalem.JPG" (THIRD-PARTY.md).
// The chapel before the front is in the photographs and not in the mapped outline, so how far it reaches is a guess.
// Not verified: the back, and the front along the road, which no photograph of ours shows straight on.
import type { Opening, Rgb, Shape, Spot } from "./shapeList";

/** Top of the statue above the courtyard, estimate. */
export const NOTRE_DAME_TOP_M = 26;

const STONE: Rgb = [0.8, 0.71, 0.57]; // warm limestone, from the photographs
const TRIM: Rgb = [0.84, 0.76, 0.63]; // lighter stone of parapets and cornices
const ROOF: Rgb = [0.65, 0.65, 0.63]; // light grey flat roofs
const STATUE: Rgb = [0.86, 0.82, 0.73]; // pale, from the photographs. What it is made of is not known to us
const DARK: Rgb = [0.05, 0.05, 0.05];
/** Tops of the middle wing, the two long wings, the low piece at the end of the southern one, and the front. */
const MID = 15, WING = 16.5, ANNEX = 7.6, FRONT = 16.8;
/** Foot of the walls around the courtyard. The ground falls to about -4 beside them. */
const YARD = -4.5;

/** The mapped outline, without the low piece at its southern end, and a little behind the two long outer walls. */
const CAP: readonly Spot[] = [
  [1.9, 89.6], [-0.9, 89.6], [-1.1, 58.9], [-7.5, 58.6], [-7.4, 40], [-5.3, 40.1], [-5.1, 32.9], [-0.5, 33], [0, 0], [9, 0.2],
  [8.8, 5.3], [46.5, 5.3], [46.7, 16], [13, 16.6], [11.9, 41.8], [16.9, 41.5], [16.7, 39.9], [17.7, 38.7], [19.6, 38.8], [20.6, 40.1],
  [20.4, 42.3], [18.3, 42.5], [18.2, 52.5], [19.6, 52.3], [21.1, 53.1], [21.3, 54.6], [20.9, 55.6], [19.7, 56.1], [17.9, 56], [16.9, 54.2],
  [14.3, 54.4], [14.6, 79.2], [45.3, 80], [45.3, 92.5], [1.9, 92.5],
];

/** The walls are straight and the mapped outline is not quite, so they stand up to half a metre outside it. */
export const NOTRE_DAME_SOLID: readonly (readonly [number, number, number, number])[] = [
  [18, 23.4, 44.5, 50.5], [12, 46.85, 5.15, 16.55], [14.4, 45.5, 79.4, 84], [1.75, 50.55, 83.65, 92.65], [-0.65, 0.5, 0.1, 33],
];

type Head = "flat" | "round";
type Range = readonly [number, number];

function row(length: number, count: number, margin: number, sill: number, wide: number, tall: number, head: Head, fill: Opening["fill"] = "window", deep = 0.2, surround = 0.14): Opening[] {
  const span = length - margin * 2;
  return Array.from({ length: count }, (_, i) => ({ at: count === 1 ? length / 2 : margin + (span * i) / (count - 1), sill, wide, tall, head, fill, deep, surround, hasSill: fill === "window" }));
}
const grid = (length: number, columns: number, margin: number, sills: readonly number[], wide: number, tall: number, head: Head): Opening[] =>
  sills.flatMap((sill) => row(length, columns, margin, sill, wide, tall, head));

const wall = (from: Spot, to: Spot, outer: Spot, bottom: number, top: number, openings: readonly Opening[]): Shape =>
  ({ kind: "wall", skin: "ashlar", tint: STONE, from, to, outer, bottom, top, openings });
const stone = (along: Range, out: Range, bottom: number, top: number): Shape => ({ kind: "box", skin: "ashlar", tint: STONE, along, out, bottom, top });
const trim = (along: Range, out: Range, bottom: number, top: number): Shape => ({ kind: "box", skin: "trim", tint: TRIM, along, out, bottom, top });
const roof = (along: Range, out: Range, bottom: number, top: number): Shape => ({ kind: "box", skin: "trim", tint: ROOF, along, out, bottom, top });

/** A round window with a stone frame, just before a wall that looks along the plan. */
function roundWindow([along, out]: Spot, up: number, radius: number, sides: number): Shape[] {
  const at = (i: number, r: number, x: number): readonly [number, number, number] => { const a = (i * 2 * Math.PI) / sides; return [along + x, up + r * Math.sin(a), out + r * Math.cos(a)]; };
  return Array.from({ length: sides }, (_, i): Shape[] => [
    { kind: "face", skin: "glass", tint: DARK, corners: [at(0, 0, 0.03), at(i, radius, 0.03), at(i + 1, radius, 0.03)], facing: [1, 0, 0] },
    { kind: "face", skin: "trim", tint: TRIM, corners: [at(i, radius, 0.05), at(i, radius + 0.2, 0.05), at(i + 1, radius + 0.2, 0.05), at(i + 1, radius, 0.05)], facing: [1, 0, 0] },
  ]).flat();
}

/** The chapel that stands out of the front under the wide arch: five sides, a stone roof with a cross, a small round turret. */
function chapel(isFine: boolean): Shape[] {
  const ring: readonly Spot[] = [[18.1, 44.7], [21, 44.7], [22.5, 46.2], [22.5, 48.8], [21, 50.3], [18.1, 50.3]], eaves = 9.8;
  const wide = ring.map(([a, o]): Spot => [a > 18.1 ? a + 0.2 : a, o + Math.sign(o - 47.5) * 0.2]), tip = [18.4, 12.6, 47.5] as const;
  const slope = (i: number): Shape => {
    const [a0, o0] = wide[i], [a1, o1] = wide[i + 1], middle = [(a0 + a1) / 2 - 18.4, (o0 + o1) / 2 - 47.5];
    return { kind: "face", skin: "trim", tint: TRIM, corners: [[a0, eaves + 0.4, o0], [a1, eaves + 0.4, o1], tip], facing: [middle[0], 3, middle[1]] };
  };
  const buttress = ([a, o]: Spot): Shape => stone([a - 0.35, a + 0.35], [o - 0.35, o + 0.35], YARD, 7.6);
  return [
    { kind: "prism", skin: "ashlar", tint: STONE, ring, bottom: YARD, top: eaves },
    { kind: "prism", skin: "trim", tint: TRIM, ring: wide, bottom: eaves - 0.1, top: eaves + 0.4 },
    ...[0, 1, 2, 3, 4].map(slope), buttress([22.4, 46.1]), buttress([22.4, 48.9]),
    { kind: "turned", skin: "ashlar", tint: STONE, middle: [22.5, 47.5], sides: isFine ? 12 : 8, profile: [[0, 5], [0.3, 5.2], [0.4, 5.6], [0.85, 6.6], [0.85, 10.4], [1, 10.6], [1, 11.2], [0, 11.2]] },
    trim([18.45, 18.6], [47.42, 47.58], 12.3, 13.9), trim([18.45, 18.6], [47, 48], 13.2, 13.36),
  ];
}

/** A low stone parapet around a roof, closed on all sides, with a cornice below it from near. */
function parapet([a0, a1]: Range, [o0, o1]: Range, base: number, isFine: boolean): Shape[] {
  const bottom = base - 0.1, top = base + 1.05, t = 0.35;
  return [
    trim([a0, a1], [o0, o0 + t], bottom, top), trim([a0, a1], [o1 - t, o1], bottom, top),
    trim([a0, a0 + t], [o0 + t, o1 - t], bottom, top), trim([a1 - t, a1], [o0 + t, o1 - t], bottom, top),
    ...(isFine ? [trim([a0 - 0.12, a1 + 0.12], [o0 - 0.12, o1 + 0.12], base - 0.28, base - 0.04)] : []),
  ];
}

/** An eight sided tower: a closed body, an open room behind slim posts, and a crown with battlements. */
function tower(middle: Spot, isFine: boolean): Shape[] {
  const r = 2.15, turn = Math.PI / 8, teeth = isFine ? 16 : 8, face = r * Math.cos(turn);
  const beside = (angle: number, reach: number): Spot => [middle[0] + Math.cos(angle) * reach, middle[1] + Math.sin(angle) * reach];
  return [
    { kind: "turned", skin: "ashlar", tint: STONE, middle, sides: 8, turn, profile: [[r, -1], [r, 14.8], [r + 0.18, 15], [r + 0.18, 15.35], [r - 0.06, 15.45], [r - 0.06, 18.4], [0, 18.4]] },
    { kind: "turned", skin: "rough", tint: [0.22, 0.21, 0.2], middle, sides: 8, turn, profile: [[r - 0.55, 18.2], [r - 0.55, 21.7], [0, 21.7]] },
    ...Array.from({ length: 8 }, (_, i) => {
      const [a, o] = beside(turn + (i * Math.PI) / 4, r - 0.22);
      return stone([a - 0.22, a + 0.22], [o - 0.22, o + 0.22], 18.2, 21.7);
    }),
    { kind: "turned", skin: "trim", tint: TRIM, middle, sides: 8, turn, profile: [[0, 21.5], [r - 0.1, 21.5], [r + 0.35, 21.85], [r + 0.35, 22.95], [0, 22.95]] },
    ...Array.from({ length: teeth }, (_, i) => {
      const [a, o] = beside((i * 2 * Math.PI) / teeth, r + 0.12);
      return trim([a - 0.2, a + 0.2], [o - 0.2, o + 0.2], 22.85, 23.5);
    }),
    // Narrow slits towards the courtyard.
    ...(isFine ? [3.5, 8, 12.5] : []).map((up): Shape => ({ kind: "box", skin: "glass", tint: DARK, along: [middle[0] + face - 0.1, middle[0] + face + 0.02], out: [middle[1] - 0.16, middle[1] + 0.16], bottom: up, top: up + 1 })),
  ];
}

/** Mary with the child, on a tall base on the roof between the towers. */
function statue(isFine: boolean): Shape[] {
  const middle: Spot = [17.5, 47.5];
  return [
    { kind: "turned", skin: "trim", tint: TRIM, middle, sides: 4, turn: Math.PI / 4, profile: [[1.5, 16.7], [1.5, 17.9], [1.15, 18.2], [1, 19.6], [1.25, 19.8], [1.25, 20], [0, 20]] },
    { kind: "turned", skin: "trim", tint: STATUE, middle, sides: isFine ? 16 : 8, profile: [[0.92, 19.95], [0.85, 20.4], [0.76, 21.8], [0.68, 23.1], [0.74, 24], [0.62, 24.7], [0.34, 25.15], [0.38, 25.55], [0.24, 25.88], [0, 26]] },
    // The child on her arm.
    { kind: "turned", skin: "trim", tint: STATUE, middle: [middle[0] + 0.45, middle[1] + 0.5], sides: 6, profile: [[0, 23.3], [0.3, 23.5], [0.26, 24.4], [0.16, 24.5], [0.2, 24.75], [0, 24.95]] },
  ];
}

export function buildNotreDame(detail: "low" | "high"): Shape[] {
  const isFine = detail === "high", arch: Head = isFine ? "round" : "flat";
  const wing = [1, 4.3, 7.6, 10.9], middle = [6.5, 10.4];
  // The road climbs beside the southern wing, so the lowest rows begin only where their windows are clear of it.
  const road = [...row(48.7, 11, 2.6, -4.2, 1.4, 2.1, "flat").filter(({ at }) => at > 42), ...row(48.7, 11, 2.6, -1, 1.4, 2.1, "flat").filter(({ at }) => at > 12), ...grid(48.7, 11, 2.6, [2.2, 5.4, 8.6, 11.8], 1.4, 2.1, "flat")];
  return [
    // One cap over the outline, so that no ground is bare. From below it reads as a cornice.
    { kind: "prism", skin: "trim", tint: TRIM, ring: CAP, bottom: 14.4, top: MID },
    // Closed bodies a little behind the walls with windows, and their roofs.
    stone([-0.25, 11.85], [16.5, 54.6], YARD, MID - 0.1), stone([-0.25, 14], [54.6, 79.5], YARD, MID - 0.1),
    roof([-0.55, 12.15], [16.4, 41.2], MID - 0.3, MID + 0.05), roof([-0.55, 11.1], [41.2, 54.5], MID - 0.3, MID + 0.05), roof([-7.2, -0.55], [40.3, 58.3], MID - 0.3, MID + 0.05),
    roof([-0.9, 14.35], [54.5, 79.45], MID - 0.3, MID + 0.05),
    stone([-7.4, 0.2], [40, 58.6], YARD, MID - 0.1), stone([-5.1, 0.2], [32.9, 40.3], YARD, MID - 0.1),
    stone([-0.25, 8.9], [0.1, 5.6], YARD, WING - 0.1), stone([-0.25, 0.4], [0.1, 32.9], YARD, MID - 0.1), roof([-0.65, 0.5], [0.15, 32.9], MID - 0.3, MID + 0.04),
    // The pavilion behind the front between the towers.
    stone([11, 17.8], [42.4, 52.6], YARD, FRONT), roof([11.1, 18.4], [42.45, 52.55], FRONT - 0.25, FRONT + 0.05),
    stone([17.7, 18.37], [42.4, 43.2], YARD, FRONT - 0.05), stone([17.7, 18.37], [51.8, 52.6], YARD, FRONT - 0.05),
    // Northern wing.
    stone([0.1, 46.4], [5.6, 16.1], YARD, WING - 0.4), roof([0.2, 46.6], [5.35, 16.3], WING - 0.55, WING),
    // Southern wing, along the road.
    stone([1.8, 45], [79.9, 92.2], -7, WING - 0.4), stone([45, 50.1], [83.8, 92.2], -7, ANNEX - 0.4),
    roof([2, 45.2], [79.7, 92.4], WING - 0.55, WING), roof([45.4, 50.3], [83.85, 92.4], ANNEX - 0.55, ANNEX),
    stone([-0.65, 2], [59, 89.7], -7, MID - 0.1), roof([-0.9, 2], [59.1, 89.6], MID - 0.3, MID + 0.04),
    // Corner piers where two walls meet.
    stone([46.2, 46.82], [5.18, 5.75], YARD, WING - 0.05), stone([46.2, 46.82], [15.95, 16.52], YARD, WING - 0.05),
    stone([1.78, 2.4], [92, 92.62], -7, WING - 0.05), stone([49.9, 50.52], [92, 92.62], -7, ANNEX - 0.05), stone([49.9, 50.52], [83.68, 84.3], -7, ANNEX - 0.05), stone([44.7, 45.35], [92, 92.55], -7, WING - 0.05),
    stone([44.7, 45.35], [79.48, 80.1], -7, WING - 0.05),
    stone([-0.62, -0.15], [0.15, 0.9], YARD, MID - 0.05), stone([-0.62, -0.15], [32.1, 32.9], YARD, MID - 0.05),
    stone([-1.02, -0.55], [59, 59.8], -7, MID - 0.05), stone([-1.02, -0.55], [88.9, 89.7], -7, MID - 0.05),
    stone([11.75, 12.22], [40.2, 41.2], YARD, MID - 0.05), stone([13.9, 14.42], [54.4, 55.2], YARD, MID - 0.05),
    // Northern wing: the courtyard, the outer side, the end.
    wall([12.2, 16.5], [46.8, 16.5], [30, 25], YARD, WING - 0.05, grid(34.6, 9, 2.2, wing, 1.35, 2.2, arch)),
    wall([46.8, 5.2], [8.8, 5.2], [28, -5], YARD, WING - 0.05, grid(38, 9, 2.2, wing, 1.35, 2.2, "flat")),
    wall([46.8, 5.2], [46.8, 16.5], [56, 11], YARD, WING - 0.05, grid(11.3, 3, 2, wing, 1.4, 2.2, arch)),
    // Southern wing: the courtyard, the road, the end with three windows on each floor.
    wall([45.3, 79.5], [14.4, 79.5], [30, 70], YARD, WING - 0.05, grid(30.9, 8, 2.2, wing, 1.35, 2.2, arch)),
    wall([1.8, 92.6], [45.42, 92.6], [26, 102], -7, WING - 0.05, road.filter(({ at }) => at < 43)),
    // Its end: two rows over the low piece, one row on it, and arches on the street.
    wall([45.4, 79.5], [45.4, 92.6], [60, 86], -7, WING - 0.05, grid(13.1, 3, 3.2, [8.5, 12.2], 1.4, 2.3, arch)),
    wall([50.5, 83.7], [50.5, 92.6], [60, 88], -7, ANNEX - 0.05, [...row(8.9, 3, 1.8, 2.8, 1.3, 2.3, arch), ...row(8.9, 2, 2.6, -5.2, 2.6, 4.4, arch, "dark", 0.3, 0.2)]),
    wall([45.4, 83.7], [50.5, 83.7], [48, 75], -7, ANNEX - 0.05, []), wall([45.4, 92.6], [50.5, 92.6], [48, 102], -7, ANNEX - 0.05, row(5.1, 1, 0, 2.8, 1.4, 2.3, "flat")),
    // The wing between them, on both sides of the towers: an arcade, a ledge, and two rows of windows.
    // South of the towers the lawn falls, so the arches there reach lower.
    wall([12.2, 16.5], [12.2, 40.5], [22, 29], YARD, MID - 0.05, [...row(24, 6, 2, 0.2, 2.7, 4.2, arch, "dark", 0.25, 0.2), ...grid(24, 7, 1.8, middle, 1.25, 2.1, "flat")]),
    wall([14.4, 54.6], [14.4, 79.5], [24, 67], YARD, MID - 0.05, [...row(24.2, 6, 2, -0.9, 2.7, 5.3, arch, "dark", 0.25, 0.2), ...grid(24.2, 7, 1.8, middle, 1.25, 2.1, "flat")]),
    trim([12.1, 12.55], [16.7, 38.6], 5, 5.75), trim([14.3, 14.75], [56.2, 79.3], 5, 5.75),
    // The front between the towers: a wide blind arch and two round windows. It stands just before the cap.
    wall([18.35, 42.5], [18.35, 52.5], [28, 47.5], YARD, FRONT - 0.05, [{ at: 5, sill: 2, wide: 7, tall: 12.1, head: "round", fill: "stone", deep: 0.4, surround: 0.35 }]),
    ...roundWindow([18.35, 43.6], 14.6, 0.6, isFine ? 16 : 8), ...roundWindow([18.35, 51.4], 14.6, 0.6, isFine ? 16 : 8),
    trim([18.1, 18.45], [42.7, 52.3], FRONT - 0.1, FRONT + 1.05), ...chapel(isFine),
    // The back, in the west.
    wall([-0.6, 32.8], [-0.6, 0.2], [-10, 16], YARD, MID - 0.05, grid(32.6, 6, 2.5, middle, 1.25, 1.9, "flat")),
    wall([-1, 89.6], [-1, 59], [-10, 74], -7, MID - 0.05, grid(30.6, 6, 2.5, middle, 1.25, 1.9, "flat")),
    ...parapet([0.1, 46.75], [5.25, 16.45], WING, isFine), ...parapet([1.85, 45.35], [79.55, 92.55], WING, isFine),
    ...parapet([45.45, 50.45], [83.75, 92.55], ANNEX, isFine), ...parapet([0, 12.1], [16.6, 79.2], MID, false),
    ...tower([18.7, 40.6], isFine), ...tower([19.2, 54.2], isFine), ...statue(isFine),
  ];
}
