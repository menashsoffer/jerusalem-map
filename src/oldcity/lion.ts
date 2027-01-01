import type { Rgb, Shape } from "./shapeList";

// Muse wrote it for this map; Claude fitted the sections, the legs and the wings to the photographs. The winged lion on the Generali Building: the stone statue only, no lettering and no logo.
// Axes: along across the narrow front (small along faces the junction), out along the body, head at small out, tail at large out.
// The paws stand at 21.65 here; generali.ts lowers the whole statue onto its own pedestal.
// Every dimension is an estimate from photographs, not verified.
// Looked at, not copied, on Wikimedia Commons: "Winged Lion- Generali Building, Jerusalem (4404425560).jpg" (zeevveez, CC BY 2.0) and
// "Generali building in Jerusalem.jpg" (Avi1111 dr. avishai teicher, CC BY-SA 4.0).

/** Metres to the tips of the wings, with the paws at 21.65. */
export const LION_TOP_M = 24.3;
export const LION_PAWS_M = 21.65;

const STONE: Rgb = [0.84, 0.8, 0.7], MANE: Rgb = [0.74, 0.68, 0.57], GROOVE: Rgb = [0.6, 0.55, 0.47];
const CENTRE = 1.7; // along the middle of the body

type Detail = "low" | "high";
type Corner = readonly [number, number, number]; // [along, up, out]
/** One elliptical section of a loft: [out, centre height, half width, half height]. */
type Section = readonly [number, number, number, number];

const point = (section: Section, angle: number): Corner => [CENTRE + section[2] * Math.cos(angle), section[1] + section[3] * Math.sin(angle), section[0]];

/** A rounded body from elliptical sections along out, closed at both ends. */
const loft = (sections: readonly Section[], sides: number, tint: Rgb): Shape[] => {
  const shapes: Shape[] = [], angle = (j: number): number => Math.PI / 2 + (j * 2 * Math.PI) / sides;
  for (let i = 1; i < sections.length; i++) {
    for (let j = 0; j < sides; j++) {
      const a = angle(j), b = angle(j + 1), mid = (a + b) / 2;
      shapes.push({
        kind: "face", skin: "ashlar", tint, facing: [Math.cos(mid), Math.sin(mid), 0],
        corners: [point(sections[i - 1], a), point(sections[i - 1], b), point(sections[i], b), point(sections[i], a)],
      });
    }
  }
  const cap = (section: Section, facing: Corner): Shape => ({ kind: "face", skin: "ashlar", tint, corners: Array.from({ length: sides }, (_, j) => point(section, angle(j))), facing });
  return [...shapes, cap(sections[0], [0, 0, -1]), cap(sections[sections.length - 1], [0, 0, 1])];
};

/** Head, mane and body in one loft. The head is held high, the mane hangs to the chest, and the body behind it is slim. */
const SECTIONS: readonly Section[] = [
  [3.28, 23.1, 0.12, 0.12], // nose
  [3.42, 23.12, 0.2, 0.22], // muzzle
  [3.56, 23.16, 0.27, 0.33], // brow
  [3.62, 23.1, 0.45, 0.58], // front of the mane
  [3.85, 23.02, 0.55, 0.68], // mane, widest and tallest
  [4.15, 22.9, 0.54, 0.7], // mane on the chest
  [4.45, 22.76, 0.46, 0.56], // shoulders
  [4.8, 22.66, 0.4, 0.43],
  [5.5, 22.62, 0.36, 0.37], // back
  [6.1, 22.63, 0.4, 0.4], // hips
  [6.45, 22.6, 0.32, 0.34], // rump
  [6.62, 22.6, 0.12, 0.15],
];
const body = (detail: Detail): Shape[] => {
  const sides = detail === "low" ? 6 : 10;
  return [...loft(SECTIONS.slice(0, 3), sides, STONE), ...loft(SECTIONS.slice(2, 7), sides, MANE), ...loft(SECTIONS.slice(6), sides, STONE)];
};

/** The tail rises from the rump, turns over and ends in a tuft. */
const tail = (detail: Detail): Shape[] => loft([[6.5, 22.75, 0.07, 0.07], [6.75, 22.97, 0.07, 0.08], [6.95, 22.95, 0.07, 0.09], [7.08, 22.7, 0.07, 0.17], [7.14, 22.36, 0.09, 0.15], [7.17, 22.2, 0.03, 0.05]], detail === "low" ? 4 : 8, MANE);

/** Four separate legs with paws on the pedestal; one foreleg steps forward. */
const legs = (detail: Detail): Shape[] => {
  const leg = (along: number, out: number, thick: number): Shape => ({
    kind: "turned", skin: "ashlar", tint: STONE, middle: [along, out], sides: detail === "low" ? 5 : 8,
    profile: [[0.19, LION_PAWS_M - 0.03], [0.18, 21.78], [0.11 * thick, 21.9], [0.13 * thick, 22.25], [0.17 * thick, 22.5], [0, 22.62]],
  });
  // The forepaw toward the junction rests on a low block of stone.
  return [{ kind: "box", skin: "ashlar", tint: STONE, along: [1.15, 1.75], out: [3.55, 4.15], bottom: LION_PAWS_M - 0.03, top: LION_PAWS_M + 0.2 }, leg(1.45, 3.9, 1), leg(1.95, 4.3, 1), leg(1.45, 6, 1.25), leg(1.95, 6.25, 1.25)];
};

/** The outline of a wing as [out, up]: it rises from the shoulder, is full at the top and sweeps back over the rump. */
const WING: readonly (readonly [number, number])[] = [[4.6, 22.95], [4.5, 23.7], [4.75, 24.15], [5.2, LION_TOP_M], [6.3, 24.1], [6.95, 23.8], [7, 23.45], [5.85, 23.05]];
/** Rows of feathers, each a strip [out, out, up at the front, up at the back]. */
const FEATHERS = [[4.95, 6.7, 23.86, 23.72], [4.95, 6.85, 23.58, 23.6], [4.95, 6.3, 23.3, 23.34]] as const;

/** Both wings, each in two layers, so that they are seen from either side. They lean outward toward the top. */
const wings = (detail: Detail): Shape[] => ([-1, 1] as const).flatMap((side): Shape[] => {
  const place = ([out, up]: readonly [number, number], shift: number): Corner => [CENTRE + side * (0.34 + 0.25 * (up - 22.95) + shift), up, out];
  const layer = (corners: readonly (readonly [number, number])[], shift: number, tint: Rgb, way: number): Shape => ({ kind: "face", skin: "ashlar", tint, corners: corners.map((corner) => place(corner, shift)), facing: [way, 0, 0] });
  const feathers = detail === "low" ? [] : FEATHERS.map(([o0, o1, front, back]) => layer([[o0, front], [o1, back], [o1, back + 0.13], [o0, front + 0.13]], 0.07, GROOVE, side));
  return [layer(WING, 0.03, STONE, side), layer(WING, -0.03, MANE, -side), ...feathers];
});

export const buildLion = (detail: Detail): Shape[] => [...body(detail), ...tail(detail), ...legs(detail), ...wings(detail)];
