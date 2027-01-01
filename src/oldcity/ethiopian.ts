// ethiopian.ts: Kidane Mehret, the Ethiopian church on Ethiopia Street, Jerusalem.
// Muse wrote it for this map. Claude fitted it to the photographs: doors, windows, gables, cross and colours.
// Axes: the zero is the centre of the church; along points east, out points south,
// up is metres above the ground at the centre. The ground falls to the north east, so the walls start at -1.5 m.
// Sources: the round outline, 28 m across, is mapped (public/data/buildings.json, from OpenStreetMap and Overture).
// English Wikipedia, "Kidane Mehret Church, Jerusalem" (read 2026-12-31): a dome of some 30 m in height.
// That the 30 m reach the tip of the cross is the choice of this map.
// Three entrances, for women, men and clerics: netaexplore.com (read by Muse 2027-01-01), not verified.
// Photographs, looked at on 2027-01-01 and not copied, all on Wikimedia Commons: "PikiWiki Israel 70293 the
// abyssinian church.jpg" (1898, public domain), "The Ethiopian Church.jpg" (RonAlmog, CC BY 2.0), "Ethiopian
// Abyssinian Church, Jerusalem 2.jpg" (Deror avi, CC BY-SA 3.0), "375 Jerusalem.jpg" (Dns1979, CC BY-SA 4.0).
// From them: gabled fronts with a pair of windows under a round one and no door; a door halfway between two
// gables, in a portal with its own small pediment; every other window is a pierced stone screen; a dark ribbed
// dome; a wide pierced cross.
// Estimates from the photographs: body to 11.5 m, drum to 17 m, dome to 24.5 m, small dome to 25.5 m, cross
// above; drum 17.8 m across, dome 14.8 m; portals 3.4 m wide and 7.4 m high.
// Not verified: which way the doors face, how many gables there are (four here), the colour of the low roofs.
import type { Opening, Rgb, Shape, Spot } from "./shapeList";

/** Metres from the ground to the tip of the cross. */
export const ETHIOPIAN_TOP_M = 30;

const STONE: Rgb = [0.72, 0.64, 0.5]; // weathered cream stone, estimate from photos
const TRIM: Rgb = [0.74, 0.66, 0.52]; // lighter dressed stone, estimate
const ROOF: Rgb = [0.3, 0.29, 0.27]; // grey metal of the low roofs: not verified, no photo shows them
const DOME: Rgb = [0.07, 0.066, 0.064]; // dark metal, between the black of 2013 and the brown grey of 2009
const METAL: Rgb = [0.11, 0.105, 0.1]; // ribs and cross, from the photos

const BODY_R = 14; // 28 m across, mapped outline
const BODY_TOP = 11.5; // estimate
const DRUM_R = 8.9; // 17.8 m across, estimate
const DRUM_TOP = 17; // estimate
const DOME_R = 7.4; // 14.8 m across, estimate
/** Where the gabled fronts face, and the doors halfway between them. Not verified. */
const GABLES = [0, 90, 180, 270] as const, DOORS = [135, 225, 315] as const;
const WALL_BOTTOM = -1.5; // below the lowest ground around the church

/** A spot on a circle: angle in degrees from east, turning towards north. */
const on = (radius: number, degrees: number): Spot => {
  const a = (degrees * Math.PI) / 180;
  return [radius * Math.cos(a), -radius * Math.sin(a)];
};

/** One straight piece of a round wall, facing out, with its openings. */
function ringWall(
  radius: number, fromDeg: number, toDeg: number, bottom: number, top: number,
  tint: Rgb, openings: readonly Opening[],
): Shape {
  return {
    kind: "wall", skin: "ashlar", tint,
    from: on(radius, fromDeg), to: on(radius, toDeg),
    outer: on(radius + 2, (fromDeg + toDeg) / 2),
    bottom, top, openings,
  };
}

/** A turned ring or slope around the centre. Profile is [radius, up]. */
function ring(profile: readonly (readonly [number, number])[], sides: number, skin: "trim" | "metal", tint: Rgb): Shape {
  return { kind: "turned", skin, tint, middle: [0, 0], profile, sides, turn: Math.PI / sides };
}

const arch = (detail: "low" | "high"): "flat" | "round" => (detail === "high" ? "round" : "flat");

/** The wide round body: 32 straight pieces, tall arched windows, every other one a pierced stone screen, none behind a front or a portal. */
function body(detail: "low" | "high"): Shape[] {
  const shapes: Shape[] = [], pieces = 32, step = 360 / pieces;
  const chord = 2 * BODY_R * Math.sin(Math.PI / pieces);
  for (let i = 0; i < pieces; i++) {
    const mid = (i + 0.5) * step;
    const isCovered = [...GABLES, ...DOORS].some((f) => Math.abs(((mid - f + 540) % 360) - 180) < 12);
    const openings: Opening[] = isCovered ? [] : [{
      at: chord / 2, sill: 3.9, wide: 1.15, tall: 4.3, head: arch(detail),
      fill: i % 2 ? "window" : "stone", surround: 0.18, hasSill: true,
    }];
    shapes.push(ringWall(BODY_R, i * step, (i + 1) * step, WALL_BOTTOM, BODY_TOP, STONE, openings));
  }
  // Cornice and the sloping roof of the outer ring, up to the drum.
  shapes.push(ring([[BODY_R - 0.05, 10.9], [BODY_R + 0.28, 10.9], [BODY_R + 0.28, 11.55], [BODY_R - 0.15, 11.6]], 32, "trim", TRIM));
  shapes.push(ring([[BODY_R + 0.05, 11.35], [DRUM_R - 0.05, 12.7]], 32, "metal", ROOF));
  return shapes;
}

interface Front { half: number; proud: number; eaves: number; peak: number; openings: readonly Opening[] }

/** A flat piece with a pediment, standing a little proud of the round wall. `degrees` is where it faces: 0 east, 90 north. */
function front(degrees: number, { half, proud, eaves, peak, openings }: Front): Shape[] {
  const faceR = BODY_R + proud, backR = BODY_R - 0.25, a = (degrees * Math.PI) / 180;
  // The ends lie along the tangent, so the front is flat.
  const c = on(faceR, degrees), back = on(backR, degrees), t: Spot = [Math.sin(a), Math.cos(a)];
  const beside = (spot: Spot, along: number): Spot => [spot[0] + t[0] * along, spot[1] + t[1] * along];
  const top: readonly (readonly [number, number])[] = [[0, eaves], [half, peak], [half * 2, eaves]];
  const shapes: Shape[] = [{
    kind: "wall", skin: "ashlar", tint: STONE, from: beside(c, -half), to: beside(c, half),
    outer: on(faceR + 2, degrees), bottom: WALL_BOTTOM, top, openings,
  }];
  const point = (base: Spot, along: number, up: number): readonly [number, number, number] => { const [x, z] = beside(base, along); return [x, up, z]; };
  for (const end of [-half, half]) {
    // The side, from the front back into the round wall, seen from both sides where it stands above the cornice.
    const outerEnd = beside(c, end), innerEnd = beside(on(Math.sqrt(BODY_R * BODY_R - end * end) - 0.1, degrees), end), away = Math.sign(end) * 2;
    shapes.push({ kind: "wall", skin: "ashlar", tint: STONE, from: outerEnd, to: innerEnd, outer: beside(outerEnd, away), bottom: WALL_BOTTOM, top: eaves });
    if (eaves > BODY_TOP) shapes.push({ kind: "wall", skin: "ashlar", tint: STONE, from: innerEnd, to: outerEnd, outer: beside(outerEnd, -away), bottom: WALL_BOTTOM, top: eaves });
    // The slope that closes the pediment from above.
    shapes.push({
      kind: "face", skin: "trim", tint: TRIM,
      corners: [point(c, end, eaves), point(c, 0, peak), point(back, 0, peak), point(back, end, eaves)],
      facing: [t[0] * Math.sign(end) * 0.6, 0.8, t[1] * Math.sign(end) * 0.6],
    });
  }
  // Back of a gable that stands above the roof, so nobody sees into the church.
  if (eaves > BODY_TOP) shapes.push({ kind: "wall", skin: "ashlar", tint: STONE, from: beside(back, half), to: beside(back, -half), outer: [0, 0], bottom: 10.5, top });
  return shapes;
}

/** A gabled front: a pair of narrow windows, a round one above them, and a small stone cross on the tip. */
function gable(detail: "low" | "high", degrees: number): Shape[] {
  const half = 2.3, proud = 0.45, peak = 13.4, head = arch(detail);
  const shapes = front(degrees, { half, proud, eaves: 11.7, peak, openings: [
    { at: half - 0.62, sill: 3.9, wide: 0.85, tall: 3.9, head, fill: "window", surround: 0.14 },
    { at: half + 0.62, sill: 3.9, wide: 0.85, tall: 3.9, head, fill: "window", surround: 0.14 },
    // An opening as wide as it is tall is as near as this kit comes to a circle.
    { at: half, sill: 8.25, wide: 0.9, tall: 0.95, head, fill: "window", surround: 0.16 },
  ] });
  // The cross stands on the ridge, just behind the front. Its arms run along the front.
  const [x, z] = on(BODY_R + proud - 0.12, degrees), isAlong = degrees % 180 === 90;
  const bar = (reach: number, bottom: number, top: number): Shape => ({
    kind: "box", skin: "trim", tint: TRIM, bottom, top,
    along: isAlong ? [x - reach, x + reach] : [x - 0.07, x + 0.07], out: isAlong ? [z - 0.07, z + 0.07] : [z - reach, z + reach],
  });
  return [...shapes, bar(0.07, peak - 0.2, 14.7), bar(0.34, 14, 14.18)];
}

/** A door halfway between two gables, in a shallow portal with a small pediment. */
const portal = (degrees: number): Shape[] => front(degrees, {
  half: 1.7, proud: 0.35, eaves: 6.4, peak: 7.4,
  openings: [{ at: 1.7, sill: -1.4, wide: 1.9, tall: 6.2, head: "round", fill: "wood", surround: 0.25 }],
});

/** The drum: alternating arched windows and blind arches, pilasters between. */
function drum(detail: "low" | "high"): Shape[] {
  const shapes: Shape[] = [], pieces = 24, step = 360 / pieces;
  const chord = 2 * DRUM_R * Math.sin(Math.PI / pieces);
  for (let i = 0; i < pieces; i++) {
    const blind = i % 2 === 1;
    shapes.push(ringWall(DRUM_R, i * step, (i + 1) * step, 11.9, DRUM_TOP, STONE, [{
      at: chord / 2, sill: 13.1, wide: 1.05, tall: 2.9, head: arch(detail),
      fill: blind ? "stone" : "window", surround: 0.15, hasSill: !blind,
    }]));
  }
  shapes.push(ring([[DRUM_R + 0.22, 12.35], [DRUM_R + 0.22, 12.8], [DRUM_R - 0.1, 12.85]], 32, "trim", TRIM));
  shapes.push(ring([[DRUM_R - 0.05, 16.75], [DRUM_R + 0.28, 16.75], [DRUM_R + 0.28, 17.2], [DRUM_R - 0.1, 17.25]], 32, "trim", TRIM));
  // Sloping ring from the drum top in to the foot of the dome.
  shapes.push(ring([[DRUM_R + 0.05, 17.05], [DOME_R + 0.05, 17.45]], 32, "metal", ROOF));
  if (detail === "high") {
    for (let i = 0; i < pieces; i++) {
      const mid = i * step;
      shapes.push(ringWall(DRUM_R + 0.16, mid - 1.4, mid + 1.4, 12.8, 16.8, TRIM, []));
      const back = ringWall(DRUM_R - 0.05, mid + 1.4, mid - 1.4, 12.8, 16.8, TRIM, []);
      if (back.kind === "wall") shapes.push({ ...back, outer: [0, 0] });
    }
  }
  return shapes;
}

const DOME_PROFILE: readonly (readonly [number, number])[] = [
  [DOME_R, 17.3], [7.35, 18.6], [6.9, 20.2], [6.0, 21.8], [4.7, 23.0], [3.1, 23.9], [1.7, 24.4], [0.6, 24.55],
]; // estimate from the photographs

/** The ribbed metal dome, the small dome on it, and the pierced Ethiopian cross. */
function dome(detail: "low" | "high"): Shape[] {
  const sides = detail === "high" ? 32 : 24;
  const shapes: Shape[] = [ring(DOME_PROFILE, sides, "metal", DOME)];
  if (detail === "high") {
    // Ribs: thin strips following the dome profile, standing 6 cm proud.
    for (let i = 0; i < 24; i++) {
      const deg = i * 15;
      for (let k = 1; k < DOME_PROFILE.length; k++) {
        const [r0, u0] = DOME_PROFILE[k - 1], [r1, u1] = DOME_PROFILE[k];
        const p = (r: number, up: number, d: number): readonly [number, number, number] => {
          const s = on(r + 0.06, d);
          return [s[0], up, s[1]];
        };
        const facing = on(1, deg);
        shapes.push({
          kind: "face", skin: "metal", tint: METAL,
          corners: [p(r0, u0, deg - 0.9), p(r0, u0, deg + 0.9), p(r1, u1, deg + 0.9), p(r1, u1, deg - 0.9)],
          facing: [facing[0], 0.45, facing[1]],
        });
      }
    }
  }
  // Small dome over the cap, to 25.5 m (estimate).
  shapes.push(ring([[1.2, 24.3], [1.1, 24.9], [0.72, 25.35], [0.14, 25.55]], sides, "metal", DOME));
  // Pierced cross: post, two crossbars, a ring and diagonal lattice, to 30 m.
  shapes.push(
    { kind: "box", skin: "metal", tint: METAL, along: [-0.09, 0.09], out: [-0.09, 0.09], bottom: 25.3, top: ETHIOPIAN_TOP_M },
    { kind: "box", skin: "metal", tint: METAL, along: [-0.09, 0.09], out: [-1.35, 1.35], bottom: 28.5, top: 28.68 },
    { kind: "box", skin: "metal", tint: METAL, along: [-0.09, 0.09], out: [-0.5, 0.5], bottom: 26.6, top: 26.76 },
  );
  const ringCentre = 28.59, ringR = 0.72;
  for (let i = 0; i < 8; i++) {
    const a0 = (i * Math.PI) / 4, a1 = ((i + 1) * Math.PI) / 4;
    const pt = (a: number, r: number, x: number): readonly [number, number, number] =>
      [x, ringCentre + r * Math.sin(a), r * Math.cos(a)];
    for (const [x, facing] of [[-0.1, -1], [0.1, 1]] as const) shapes.push({
      kind: "face", skin: "metal", tint: METAL,
      corners: [pt(a0, ringR - 0.09, x), pt(a1, ringR - 0.09, x), pt(a1, ringR + 0.09, x), pt(a0, ringR + 0.09, x)],
      facing: [facing, 0, 0],
    });
  }
  for (const flip of [-1, 1]) for (const [x, facing] of [[-0.1, -1], [0.1, 1]] as const) shapes.push({
    kind: "face", skin: "metal", tint: METAL,
    corners: [
      [x, ringCentre - 0.86, -0.76 * flip], [x, ringCentre - 0.76, -0.86 * flip],
      [x, ringCentre + 0.86, 0.76 * flip], [x, ringCentre + 0.76, 0.86 * flip],
    ],
    facing: [facing, 0, 0],
  });
  return shapes;
}

/** The gabled fronts and the portals stand a little outside the round outline. A portal lies aslant, so three small squares follow it. */
export const ETHIOPIAN_SOLID: readonly (readonly [number, number, number, number])[] = [
  [13, 14.5, -2.35, 2.35], [-14.5, -13, -2.35, 2.35], [-2.35, 2.35, 13, 14.5], [-2.35, 2.35, -14.5, -13],
  ...([[-1, -1], [-1, 1], [1, 1]] as const).flatMap(([a, o]) => ([[10.95, 9.35], [10.15, 10.15], [9.35, 10.95]] as const).map(([along, out]) => [a * along - 0.45, a * along + 0.45, o * out - 0.45, o * out + 0.45] as const)),
];

export function buildEthiopian(detail: "low" | "high"): Shape[] {
  return [
    ...body(detail),
    ...GABLES.flatMap((degrees) => gable(detail, degrees)),
    ...DOORS.flatMap(portal),
    ...drum(detail),
    ...dome(detail),
  ];
}
