import type { Opening, Rgb, Shape, Skin, Spot } from "./shapeList";

// Muse wrote it for this map; Claude rounded the two arms, raised the windows that the low rooms around the chapel would hide, and fitted it to the photographs.
// The chapel and the bell tower of the Italian Hospital. The blocks around them are in italianBlocks.ts, on the same axes:
// "along" runs east and the street is at 48.5, "out" runs south, zero is the courtyard in the west. The street is about 4 m lower.
// Sources: no written height was found. Every dimension is an estimate from the two photographs below and from the mapped outline, good to about 1.5 m, and less in the tower.
// Looked at, not copied, on Wikimedia Commons: "PikiWiki Israel 67622 bell tower and italian hospital.jpg" (Tsilla Nahari, CC BY 2.5),
// "Italian Hospital (9198090287).jpg" (someone10x, CC BY 2.0).

/** Metres from the courtyard to the top of the tower. Estimate. */
export const ITALIAN_TOP_M = 34;

const STONE: Rgb = [0.72, 0.68, 0.6], ROUGH: Rgb = [0.68, 0.63, 0.54], TRIM: Rgb = [0.79, 0.75, 0.67], TILES: Rgb = [0.95, 0.8, 0.68];
const BOTTOM = -5;

type Detail = "low" | "high";
type Corner = readonly [number, number, number];

const wall = (from: Spot, to: Spot, outer: Spot, bottom: number, top: number | readonly (readonly [number, number])[], openings: readonly Opening[] = [], skin: Skin = "ashlar", tint: Rgb = STONE): Shape =>
  ({ kind: "wall", skin, tint, from, to, outer, bottom, top, openings });
const box = (along: readonly [number, number], out: readonly [number, number], bottom: number, top: number, skin: Skin = "ashlar", tint: Rgb = STONE): Shape => ({ kind: "box", skin, tint, along, out, bottom, top });
const face = (corners: readonly Corner[], facing: Corner, skin: Skin = "tiles", tint: Rgb = TILES): Shape => ({ kind: "face", skin, tint, corners, facing });

/** A window; pointed nearby, flat from far away unless it has to read as an arch. */
const win = (detail: Detail, at: number, sill: number, wide: number, tall: number, isArch = false): Opening =>
  ({ at, sill, wide, tall, head: isArch || detail === "high" ? "pointed" : "flat", fill: "dark", deep: 0.5, surround: 0.12 });

/** Corners of a regular octagon whose flat sides face the compass points. */
const octagon = (centre: Spot, radius: number): Spot[] => Array.from({ length: 8 }, (_, i) => { const a = ((22.5 + 45 * i) * Math.PI) / 180; return [centre[0] + radius * Math.cos(a), centre[1] + radius * Math.sin(a)] as const; });

/** Walls of a drum or an apse, on the sides whose middle passes `keep`. */
const octagonWalls = (centre: Spot, radius: number, bottom: number, top: number, keep: (middle: Spot) => boolean, openings: (length: number, middle: Spot) => Opening[]): Shape[] => {
  const ring = octagon(centre, radius);
  return ring.flatMap((from, i) => {
    const to = ring[(i + 1) % 8], middle: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    return keep(middle) ? [wall(from, to, [centre[0] + (middle[0] - centre[0]) * 2, centre[1] + (middle[1] - centre[1]) * 2], bottom, top, openings(Math.hypot(to[0] - from[0], to[1] - from[1]), middle))] : [];
  });
};
const cone = (centre: Spot, radius: number, eaves: number, apex: number): Shape => ({ kind: "turned", skin: "tiles", tint: TILES, middle: centre, sides: 8, turn: Math.PI / 8, profile: [[radius, eaves], [0.01, apex]] });
/** A band of stone around an octagon. A prism has no underside, and people look up at this one. */
const corniceRing = (centre: Spot, radius: number, bottom: number, top: number): Shape[] => [
  { kind: "prism", skin: "trim", tint: TRIM, ring: octagon(centre, radius), bottom, top },
  face(octagon(centre, radius).map(([along, out]) => [along, bottom, out]), [0, -1, 0], "trim", TRIM),
];

/** A flat band of stone in the form of a pointed arch, just before a wall that runs from one spot to another. */
const archBand = (from: Spot, to: Spot, centre: Spot, sill: number, spring: number, half: number, rise: number, thick: number): Shape[] => {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]), way: Spot = [(to[0] - from[0]) / long, (to[1] - from[1]) / long], middle: Spot = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const far = Math.hypot(middle[0] - centre[0], middle[1] - centre[1]), out: Spot = [(middle[0] - centre[0]) / far, (middle[1] - centre[1]) / far];
  const at = (shift: number, up: number): Corner => [middle[0] + way[0] * shift + out[0] * 0.05, up, middle[1] + way[1] * shift + out[1] * 0.05];
  const line = (grow: number): (readonly [number, number])[] => [[half + grow, sill], ...[[1, 0], [0.93, 0.32], [0.74, 0.62], [0.42, 0.86], [0, 1]].map(([x, y]) => [(half + grow) * x, spring + (rise + grow) * y] as const)];
  const inner = line(0), outer = line(thick);
  return inner.slice(1).flatMap((_, i) => [1, -1].map((side) => face([at(side * inner[i][0], inner[i][1]), at(side * outer[i][0], outer[i][1]), at(side * outer[i + 1][0], outer[i + 1][1]), at(side * inner[i + 1][0], inner[i + 1][1])], [out[0], 0, out[1]], "trim", TRIM)));
};

/** The lantern over the crossing: on each of its eight sides one pointed arch, and nearby three narrow windows under it. */
const lantern = (detail: Detail): Shape[] => {
  const centre: Spot = [33, 49.2], ring = octagon(centre, 5.3);
  return [
    ...octagonWalls(centre, 5.3, 9.5, 18.1, () => true, (length) => detail === "low"
      ? [{ at: length / 2, sill: 14, wide: 2.2, tall: 3, head: "pointed", fill: "dark", deep: 0.5 }]
      : [-0.78, 0, 0.78].map((shift): Opening => ({ at: length / 2 + shift, sill: 14, wide: 0.58, tall: shift === 0 ? 2.5 : 2, head: "pointed", fill: "dark", deep: 0.5 }))),
    ...(detail === "low" ? [] : ring.flatMap((from, i) => archBand(from, ring[(i + 1) % 8], centre, 14, 15.6, 1.3, 1.6, 0.25))),
    ...corniceRing(centre, 5.55, 18.05, 18.35), cone(centre, 5.6, 18.3, 20.2),
    { kind: "turned", skin: "trim", tint: TRIM, middle: centre, sides: 8, profile: [[0.14, 20], [0.3, 20.35], [0.01, 20.7]] },
  ];
};

/** The arms to the north and south end in half octagons, all under tiles. The street photograph shows the northern one; the southern one is built alike. */
const ARM = 4.5, EAVES = 9.5, RIDGE = 12.2, ENDS = [44.6, 54] as const;
const arms = (detail: Detail): Shape[] => {
  const radius = ARM / Math.cos(Math.PI / 8), [north, south] = ENDS, corner = ARM * Math.tan(Math.PI / 8);
  const end = (out: number, way: 1 | -1): Shape[] => {
    const centre: Spot = [33, out];
    return [
      ...octagonWalls(centre, radius, BOTTOM, EAVES, (middle) => (middle[1] - out) * way > -0.1, (length, middle) => {
        if ((middle[1] - out) * way < 0.5) return [];
        return [middle[0] > 34 ? win(detail, length / 2, 1.8, 0.95, 5.6, true) : win(detail, length / 2, 6.7, 0.9, 2.1, true)];
      }),
      { kind: "prism", skin: "ashlar", tint: STONE, ring: octagon(centre, radius - 0.65), bottom: BOTTOM, top: EAVES - 0.1 },
      ...corniceRing(centre, radius + 0.2, EAVES - 0.25, EAVES + 0.05), cone(centre, radius + 0.3, EAVES, RIDGE),
    ];
  };
  return [
    ...end(north, -1), ...end(south, 1),
    box([29.1, 36.9], [north, south], BOTTOM, EAVES - 0.1),
    wall([28.5, north + corner - 0.02], [28.5, south - corner + 0.02], [27, 49.2], BOTTOM, EAVES),
    face([[28.22, EAVES, north], [28.22, EAVES, south], [33, RIDGE, south], [33, RIDGE, north]], [-0.5, 0.87, 0]),
    face([[37.78, EAVES, south], [37.78, EAVES, north], [33, RIDGE, north], [33, RIDGE, south]], [0.5, 0.87, 0]),
  ];
};

/** The round window over the portal: a stone ring and glass. */
const roundWindow = (): Shape[] => {
  const disc = (radius: number, along: number, skin: Skin, tint: Rgb): Shape =>
    face(Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return [along, 7.9 + radius * Math.sin(a), 49.25 + radius * Math.cos(a)] as const; }), [1, 0, 0], skin, tint);
  return [disc(1.45, 46.95, "trim", TRIM), disc(1.2, 47, "glass", [0.13, 0.16, 0.2])];
};

/** The nave toward the street, with its gabled front. */
const nave = (detail: Detail): Shape[] => {
  const gable = [[0, 9.95], [5.25, 13.85], [10.5, 9.95]] as const;
  // Nearby: a row of small blind arches that climbs under the gable.
  const climbing = detail === "low" ? [] : Array.from({ length: 12 }, (_, i): Opening => { const at = 0.72 + i * 0.824; return { at, sill: 9.95 + (3.9 * (5.25 - Math.abs(at - 5.25))) / 5.25 - 1.75, wide: 0.5, tall: 0.8, head: "round", fill: "stone", deep: 0.1 }; });
  return [
    box([37.7, 46.2], [44.7, 53.8], BOTTOM, 9.9),
    wall([37, 44], [46.9, 44], [42, 42.5], BOTTOM, 10, [win(detail, 5.6, 2, 1.1, 4)]),
    wall([46.9, 54.5], [37, 54.5], [42, 56], BOTTOM, 10, [win(detail, 2.5, 2, 1.1, 4), win(detail, 5.5, 2, 1.1, 4)]),
    wall([46.9, 44], [46.9, 54.5], [48.5, 49.25], BOTTOM, gable, [{ at: 5.25, sill: -2.82, wide: 2.2, tall: 5, head: "pointed", fill: "wood", deep: 0.5, surround: 0.35 }, ...climbing]),
    wall([46.84, 54.5], [46.84, 44], [45, 49.25], 9.5, gable),
    // The gabled frame of the portal, and the cornice along the gable.
    face([[47.02, 1.9, 47.35], [47.02, 1.9, 47.75], [47.02, 4.6, 49.25], [47.02, 5.2, 49.25]], [1, 0, 0], "trim", TRIM), face([[47.02, 1.9, 51.15], [47.02, 1.9, 50.75], [47.02, 4.6, 49.25], [47.02, 5.2, 49.25]], [1, 0, 0], "trim", TRIM),
    ...([43.7, 54.8] as const).flatMap((edge): Shape[] => {
      const way = edge < 49 ? -1 : 1, low = 9.85, high = 13.95, thick = 0.5;
      return [
        face([[47.12, low - thick, edge], [47.12, low, edge], [47.12, high, 49.25], [47.12, high - thick, 49.25]], [1, 0, 0], "trim", TRIM),
        face([[46.88, low, edge], [47.12, low, edge], [47.12, high, 49.25], [46.88, high, 49.25]], [0, 1, 0.77 * way], "trim", TRIM),
        face([[46.88, low - thick, edge], [47.12, low - thick, edge], [47.12, high - thick, 49.25], [46.88, high - thick, 49.25]], [0, -1, -0.77 * way], "trim", TRIM),
        face([[46.88, low - thick, edge], [47.12, low - thick, edge], [47.12, low, edge], [46.88, low, edge]], [0, 0, way], "trim", TRIM),
      ];
    }),
    ...roundWindow(),
    // The eaves, seen from below.
    ...([[43.7, 44.02], [54.48, 54.8]] as const).map(([from, to]) => face([[36.7, 9.86, from], [46.92, 9.86, from], [46.92, 9.86, to], [36.7, 9.86, to]], [0, -1, 0], "trim", TRIM)),
    face([[36.7, 9.85, 43.7], [46.88, 9.85, 43.7], [46.88, 13.95, 49.25], [36.7, 13.95, 49.25]], [0, 0.81, -0.59]),
    face([[46.88, 9.85, 54.8], [36.7, 9.85, 54.8], [36.7, 13.95, 49.25], [46.88, 13.95, 49.25]], [0, 0.81, 0.59]),
  ];
};

/** The apse toward the courtyard, seen over the arcade. */
const apse = (detail: Detail): Shape[] => {
  const centre: Spot = [29.5, 48.5];
  return [
    ...octagonWalls(centre, 4.8, BOTTOM, 8.8, (middle) => middle[0] < 30.6, (length, middle) => (middle[0] < 28 ? [win(detail, length / 2, 6.6, 0.7, 1.7, true)] : [])),
    ...corniceRing(centre, 5, 8.65, 8.95), cone(centre, 5.05, 8.9, 11.8),
  ];
};

/** The bell tower: rough stone, a gallery with battlements on corbels, and an open bell chamber with a horn on each corner. */
const tower = (detail: Detail): Shape[] => {
  const slits = [2.5, 10, 17.5].map((sill): Opening => ({ at: 2.3, sill, wide: 0.28, tall: 1.4, head: "flat", fill: "dark", deep: 0.4 }));
  const shapes: Shape[] = [
    box([17.7, 20.9], [55.6, 58.8], BOTTOM, 22.8, "rough", ROUGH), box([17.05, 21.55], [54.95, 59.45], 22.7, 24.6, "rough", ROUGH),
    wall([17, 54.9], [17, 59.5], [15.5, 57.2], BOTTOM, 22.8, slits, "rough", ROUGH), wall([21.6, 59.5], [21.6, 54.9], [23, 57.2], BOTTOM, 22.8, slits.slice(1), "rough", ROUGH),
    wall([21.6, 54.9], [17, 54.9], [19.3, 53.5], BOTTOM, 22.8, slits.slice(1), "rough", ROUGH), wall([17, 59.5], [21.6, 59.5], [19.3, 61], BOTTOM, 22.8, slits, "rough", ROUGH),
  ];
  const along = (count: number, from: number, to: number): number[] => Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));
  const corbels = detail === "low" ? 3 : 6, teeth = detail === "low" ? 3 : 5;
  // A box has no underside, and the corbels are seen from below.
  const corbel = ([a0, a1]: readonly [number, number], [o0, o1]: readonly [number, number]): Shape[] => [box([a0, a1], [o0, o1], 23, 24.6, "trim", TRIM), face([[a0, 23, o0], [a1, 23, o0], [a1, 23, o1], [a0, 23, o1]], [0, -1, 0], "trim", TRIM)];
  for (const o of along(corbels, 55.05, 58.95)) for (const a of [[16.6, 17.1], [21.5, 22]] as const) shapes.push(...corbel(a, [o, o + 0.4]));
  for (const a of along(corbels, 17.15, 21.05)) for (const o of [[54.4, 54.95], [59.45, 60]] as const) shapes.push(...corbel([a, a + 0.4], o));
  // The gallery: a slab that is seen from below, and a solid parapet with battlements.
  shapes.push(box([16.5, 22.1], [54.3, 60.1], 24.55, 25.05), face([[16.5, 24.55, 54.3], [22.1, 24.55, 54.3], [22.1, 24.55, 60.1], [16.5, 24.55, 60.1]], [0, -1, 0], "ashlar", STONE));
  shapes.push(box([16.5, 16.95], [54.3, 60.1], 25, 26.2), box([21.65, 22.1], [54.3, 60.1], 25, 26.2), box([16.95, 21.65], [54.3, 54.75], 25, 26.2), box([16.95, 21.65], [59.65, 60.1], 25, 26.2));
  for (const o of along(teeth, 54.32, 59.5)) for (const a of [[16.52, 16.93], [21.67, 22.08]] as const) shapes.push(box(a, [o, o + 0.58], 26.15, 27.1, "trim", TRIM));
  for (const a of along(teeth, 16.95, 21.07).slice(1, -1)) for (const o of [[54.32, 54.73], [59.67, 60.08]] as const) shapes.push(box([a, a + 0.58], o, 26.15, 27.1, "trim", TRIM));
  // The bell chamber: an arch on each side through a thick wall, so one sees the sky through it, and a bell inside.
  const arch: Opening = { at: 2.2, sill: 27.4, wide: 2.3, tall: 4.1, head: "round", fill: "none", deep: 0.5, surround: 0.18 }, inner: Opening = { ...arch, at: 1.7, deep: 0.02, surround: 0 };
  const [a0, a1, o0, o1] = [17.1, 21.5, 55, 59.4], [p0, p1, q0, q1] = [a0 + 0.5, a1 - 0.5, o0 + 0.5, o1 - 0.5], core: Spot = [19.3, 57.2];
  shapes.push(
    wall([a0, o0], [a0, o1], [15.5, 57.2], 25, 32.9, [arch]), wall([a1, o1], [a1, o0], [23, 57.2], 25, 32.9, [arch]),
    wall([a1, o0], [a0, o0], [19.3, 53.5], 25, 32.9, [arch]), wall([a0, o1], [a1, o1], [19.3, 61], 25, 32.9, [arch]),
    wall([p0, q0], [p0, q1], core, 27, 32.7, [inner]), wall([p1, q1], [p1, q0], core, 27, 32.7, [inner]), wall([p1, q0], [p0, q0], core, 27, 32.7, [inner]), wall([p0, q1], [p1, q1], core, 27, 32.7, [inner]),
    box([a0 + 0.1, a1 - 0.1], [o0 + 0.1, o1 - 0.1], 25, 27.38),
    { kind: "turned", skin: "metal", tint: [0.16, 0.13, 0.08], middle: core, sides: detail === "low" ? 6 : 10, profile: [[0, 29.1], [0.55, 29.1], [0.4, 29.5], [0.3, 30], [0.05, 30.2], [0.05, 32.6]] },
    box([16.9, 21.7], [54.8, 59.6], 32.55, 33.1, "trim", TRIM), face([[16.9, 32.55, 54.8], [21.7, 32.55, 54.8], [21.7, 32.55, 59.6], [16.9, 32.55, 59.6]], [0, -1, 0], "trim", TRIM),
    ...[[16.9, 17.7], [20.9, 21.7]].flatMap(([a0, a1]) => [[54.8, 55.6], [58.8, 59.6]].map(([o0, o1]) => box([a0, a1], [o0, o1], 33.05, ITALIAN_TOP_M, "trim", TRIM))),
  );
  return shapes;
};

export const buildItalianChapel = (detail: Detail): Shape[] => [...arms(detail), ...nave(detail), ...apse(detail), ...lantern(detail), ...tower(detail)];
