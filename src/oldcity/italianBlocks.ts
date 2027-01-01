import type { Opening, Rgb, Shape, Spot } from "./shapeList";

// Instinct wrote it for this map; Claude moved the rows of windows to the heights in the photographs and closed the ground around the chapel.
// The Italian Hospital on Shivtei Israel Street, without its chapel and tower: two tall blocks with battlements, low links, an arcade and a wing.
// Axes: "along" runs east and the street is at 48.5. "Out" runs south, 0 to 97.3. Zero is the courtyard in the west.
// The street is about 4 m lower, so the walls start at -5 m.
//
// Sources, read on 2026-12-31 and 2027-01-01:
//   Outline: public/data/buildings.json, id c3952918-afe4-4593-80bb-982fd7f1e0fb.
//   No written height was found. All heights and window rows are estimates from the two photographs named below, good to about 1.5 m.
// Looked at, not copied, on Wikimedia Commons: "PikiWiki Israel 67622 bell tower and italian hospital.jpg" (Tsilla Nahari, CC BY 2.5),
// "Italian Hospital (9198090287).jpg" (someone10x, CC BY 2.0).
// Not verified: the southern and northern sides and the south western wing, which are not seen from near in either photograph.

/** Metres from the courtyard to the top of the battlements. Estimate. */
export const ITALIAN_BLOCK_TOP_M = 16.6;

const STONE: Rgb = [0.72, 0.68, 0.6], TRIM: Rgb = [0.79, 0.75, 0.67], TILE: Rgb = [0.95, 0.8, 0.68];
const BOTTOM = -5, ROOF = 15.6, LINK = 6.3, WING = 9.5;

/** [along, along, out, out, top] */
const BODIES: readonly (readonly [number, number, number, number, number])[] = [
  [22.85, 48.45, 0.05, 22.45, ROOF], // the northern block
  [22.75, 42.35, 22.45, 39.25, LINK], // the link beside it
  [19.85, 25.95, 33.05, 54.35, LINK], // the arcade along the courtyard
  [21.55, 25.95, 54.35, 58.65, LINK],
  [25.95, 28.6, 39.25, 58.55, LINK - 0.06], // low rooms behind the chapel
  [28.6, 42.4, 39.25, 44.05, 0.1], [42.4, 46.85, 39.25, 44.05, 0.1], // the yards on both sides of the chapel, above the street
  [28.6, 36.7, 54.45, 58.55, 0.1], [36.7, 46.85, 54.45, 58.55, 0.1],
  [21.55, 36.65, 58.55, 74.05, LINK], // the link beside the southern block
  [18.45, 36.55, 74.05, 78.05, ROOF],
  [13.35, 36.55, 78.05, 97.25, ROOF], // the southern block
  [0.1, 13.35, 78.05, 94.55, WING], // the south western wing
];
/** Walls end below the edge of the roof. Behind a wall with windows the body steps back, so that no window drowns in it. */
const UNDER = 0.2, BACK = 0.3, DEEP = 0.2;

type Head = NonNullable<Opening["head"]>;
const row = (count: number, length: number, sill: number, tall: number, wide: number, head: Head, fill: Opening["fill"] = "window"): Opening[] =>
  Array.from({ length: count }, (_, i) => ({ at: (length * (i + 0.5)) / count, sill, wide, tall, head, fill, deep: DEEP, ...(fill === "stone" ? {} : { surround: 0.22, hasSill: true }) }));
/** The three storeys of a block, as the street front shows them: tall windows below, the tallest in the middle, small ones above. */
const storeys = (count: number, length: number, head: Head, from = 0): Opening[] =>
  [row(count, length, 1.5, 2.6, 1.25, head), row(count, length, 6.8, 2.9, 1.35, head), row(count, length, 11.9, 1.75, 1.05, "flat")].slice(from).flat();

/** A body steps back wherever one of the walls runs along its side; its roof keeps the full size. */
const bodyBehind = (walls: readonly Shape[]) => ([a0, a1, o0, o1, top]: (typeof BODIES)[number]): Shape[] => {
  const on = (k: 0 | 1, edge: number, low: number, high: number): number => (walls.some((w) => w.kind === "wall" && Math.abs(w.from[k] - edge) < 0.12 && Math.abs(w.to[k] - edge) < 0.12 && Math.min(w.from[1 - k], w.to[1 - k]) < high - 1 && Math.max(w.from[1 - k], w.to[1 - k]) > low + 1) ? BACK : 0);
  return [
    { kind: "box", skin: "ashlar", tint: STONE, along: [a0 + on(0, a0, o0, o1), a1 - on(0, a1, o0, o1)], out: [o0 + on(1, o0, a0, a1), o1 - on(1, o1, a0, a1)], bottom: BOTTOM, top: top - UNDER },
    { kind: "box", skin: "trim", tint: TRIM, along: [a0, a1], out: [o0, o1], bottom: top - UNDER, top },
  ];
};

/** The sides that the two blocks turn to each other are almost blank: one column of twin pointed windows. */
const twins = (at: number, sills: readonly number[]): Opening[] => sills.flatMap((sill) => [-0.6, 0.6].map((shift): Opening => ({ at: at + shift, sill, wide: 0.9, tall: 2.1, head: "pointed", fill: "window", deep: DEEP })));

const facade = (from: Spot, to: Spot, outer: Spot, bottom: number, top: number, openings: readonly Opening[]): Shape => ({ kind: "wall", skin: "ashlar", tint: STONE, from, to, outer, bottom, top, openings });

/** The band of stone under the battlements. */
const cornice = (a0: number, a1: number, o0: number, o1: number, top: number): Shape[] =>
  ([[[a0 - 0.3, a1 + 0.3], [o0 - 0.3, o0 + 0.05]], [[a0 - 0.3, a1 + 0.3], [o1 - 0.05, o1 + 0.3]], [[a0 - 0.3, a0 + 0.05], [o0, o1]], [[a1 - 0.05, a1 + 0.3], [o0, o1]]] as const)
    .flatMap(([along, out]): Shape[] => [
      { kind: "box", skin: "trim", tint: TRIM, along, out, bottom: top - 0.55, top: top - 0.25 },
      { kind: "face", skin: "trim", tint: TRIM, corners: [[along[0], top - 0.55, out[0]], [along[1], top - 0.55, out[0]], [along[1], top - 0.55, out[1]], [along[0], top - 0.55, out[1]]], facing: [0, -1, 0] },
    ]);

/** Square merlons, a metre wide with about a metre between them, on all four sides of a block. */
const battlements = (a0: number, a1: number, o0: number, o1: number, step: number, fewest: number): Shape[] => {
  const spread = (from: number, to: number): number[] => { const count = Math.max(fewest, Math.round((to - from) / step)), gap = (to - from) / count; return Array.from({ length: count }, (_, i) => from + gap * (i + 0.5)); };
  const tooth = (along: readonly [number, number], out: readonly [number, number]): Shape => ({ kind: "box", skin: "trim", tint: TRIM, along, out, bottom: ROOF - 0.05, top: ITALIAN_BLOCK_TOP_M });
  return [
    ...spread(a0, a1).flatMap((a) => [tooth([a - 0.5, a + 0.5], [o0, o0 + 0.45]), tooth([a - 0.5, a + 0.5], [o1 - 0.45, o1])]),
    ...spread(o0 + 1, o1 - 1).flatMap((o) => [tooth([a0, a0 + 0.45], [o - 0.5, o + 0.5]), tooth([a1 - 0.45, a1], [o - 0.5, o + 0.5])]),
  ];
};
/** A low parapet on the edge of a flat roof. */
const parapet = (along: readonly [number, number], out: readonly [number, number], roof: number): Shape => ({ kind: "box", skin: "trim", tint: TRIM, along, out, bottom: roof - 0.02, top: roof + 0.7 });

export const buildItalianBlocks = (detail: "low" | "high"): Shape[] => {
  const high = detail === "high", head: Head = high ? "pointed" : "flat", shapes: Shape[] = [];
  const blind = (count: number, length: number): Opening[] => (high ? row(count, length, 14.15, 0.8, 0.8, "pointed", "stone") : []);
  const [step, fewest] = high ? [1.95, 9] : [3.6, 5];
  shapes.push(...battlements(22.8, 48.5, 0, 22.5, step, fewest), ...battlements(13.3, 36.6, 78, 97.3, step, fewest), ...battlements(18.4, 36.6, 74, 78, 2.2, 1).filter((_, i) => i % 2 === 0));
  shapes.push(...cornice(22.8, 48.5, 0, 22.5, ROOF), ...cornice(13.3, 36.6, 78, 97.3, ROOF));
  const top = ROOF - UNDER;
  const walls: Shape[] = [
    // The northern block: street, courtyard, north, and the part of its southern side above the link.
    facade([48.5, 0], [48.5, 22.5], [49, 11], BOTTOM, top, [...row(6, 22.4, -1.9, 1.1, 1.1, "flat"), ...storeys(6, 22.4, head), ...blind(18, 22.4)]),
    facade([22.8, 0], [22.8, 22.5], [22.3, 11], BOTTOM, top, [...storeys(6, 22.4, "flat"), ...blind(18, 22.4)]),
    facade([22.8, 0], [48.5, 0], [36, -0.5], BOTTOM, top, storeys(7, 25.5, head)),
    facade([22.8, 22.5], [48.5, 22.5], [36, 23], BOTTOM, top, [...twins(13, [7.6, 11.6]), ...blind(20, 25.5)]),
    // The southern block.
    facade([36.6, 74], [36.6, 97.3], [37.1, 86], BOTTOM, top, [...row(6, 23.1, -1.9, 1.1, 1.1, "flat"), ...storeys(6, 23.1, head), ...blind(18, 23.1)]),
    facade([13.3, 97.3], [36.6, 97.3], [25, 97.8], BOTTOM, top, storeys(6, 23.1, head)),
    facade([18.4, 74], [36.6, 74], [28, 73.5], BOTTOM, top, [...twins(9, [11.6]), ...blind(14, 18)]),
    facade([13.3, 78], [13.3, 97.3], [12.8, 86], BOTTOM, top, row(5, 19.1, 11.9, 1.75, 1.05, "flat")),
    facade([18.4, 74], [18.4, 78], [17.9, 76], BOTTOM, top, storeys(1, 4, "flat")),
    facade([13.3, 78], [18.4, 78], [16, 77.5], WING - UNDER, top, row(1, 5.1, 11.9, 1.75, 1.05, "flat")),
    // The wing.
    facade([0.05, 94.6], [13.3, 94.6], [6, 95.1], BOTTOM, WING - UNDER, [...row(4, 13.1, 1.2, 2.2, 1.1, head), ...row(4, 13.1, 5.6, 2, 1.1, "flat")]),
    facade([0.05, 78], [0.05, 94.6], [-0.5, 86], BOTTOM, WING - UNDER, [...row(5, 16.4, 1.2, 2.2, 1.1, head), ...row(5, 16.4, 5.6, 2, 1.1, "flat")]),
    facade([0.05, 78], [18.4, 78], [9, 77.5], BOTTOM, WING - UNDER, [...row(5, 18.2, 1.2, 2.2, 1.1, "flat"), ...row(5, 18.2, 5.6, 2, 1.1, "flat")]),
    // The links, one storey high: pointed windows over a cellar to the street, small square ones to the courtyard.
    facade([42.4, 22.5], [42.4, 39.3], [42.9, 31], BOTTOM, LINK - UNDER, [...row(4, 16.6, 1.5, 2.6, 1.25, "pointed"), ...row(4, 16.6, -1.9, 1.1, 1.1, "flat")]),
    facade([36.7, 58.6], [36.7, 74], [37.2, 66], BOTTOM, LINK - UNDER, [...row(4, 15.2, 1.5, 2.6, 1.25, "pointed"), ...row(4, 15.2, -1.9, 1.1, 1.1, "flat")]),
    facade([22.7, 22.5], [22.7, 33], [22.2, 28], BOTTOM, LINK - UNDER, row(3, 10.3, 1.6, 1.8, 1, "flat")),
    facade([21.5, 58.6], [21.5, 74], [21, 66], BOTTOM, LINK - UNDER, row(3, 15.2, 1.4, 1.8, 1.2, "flat")),
    facade([25.9, 39.3], [42.4, 39.3], [34, 39.8], BOTTOM, LINK - UNDER, []), facade([25.9, 58.6], [36.7, 58.6], [31, 58.1], BOTTOM, LINK - UNDER, []),
    facade([19.8, 33], [22.7, 33], [21, 32.5], BOTTOM, LINK - UNDER, []), facade([19.8, 54.4], [21.5, 54.4], [20.6, 54.9], BOTTOM, LINK - UNDER, []),
    // Two links stand 10 cm before the block they touch: a narrow piece closes each jog.
    facade([22.7, 22.5], [22.9, 22.5], [22.8, 22], BOTTOM, LINK, []), facade([36.5, 74], [36.7, 74], [36.6, 74.5], BOTTOM, LINK, []),
    // The arcade, glazed: eight pointed arches side by side, then a window.
    facade([19.8, 33], [19.8, 54.4], [19.3, 44], BOTTOM, LINK - UNDER, [
      ...Array.from({ length: 8 }, (_, i): Opening => ({ at: 4.9 + 2 * i, sill: 0.4, wide: 1.55, tall: 3.5, head: "pointed", fill: "window", deep: DEEP })), { at: 1.8, sill: 1.6, wide: 1, tall: 1.8, head: "flat", fill: "window", deep: DEEP, hasSill: true }]),
  ];
  shapes.push(
    ...walls, ...BODIES.flatMap(bodyBehind(walls)),
    parapet([42.05, 42.35], [22.6, 39.25], LINK), parapet([19.9, 20.2], [33.1, 54.3], LINK), parapet([22.8, 23.1], [22.6, 33], LINK), parapet([21.6, 21.9], [58.6, 74], LINK), parapet([36.3, 36.6], [58.6, 74], LINK),
    parapet([46.55, 46.85], [39.4, 43.9], 0.1), parapet([46.55, 46.85], [54.6, 58.5], 0.1),
    { kind: "box", skin: "ashlar", tint: STONE, along: [0.15, 2.6], out: [92.05, 94.5], bottom: WING - 0.05, top: 11.5 },
    { kind: "turned", skin: "tiles", tint: TILE, middle: [1.35, 93.3], sides: 4, turn: Math.PI / 4, profile: [[1.95, 11.45], [0, 12.3]] },
    { kind: "face", skin: "trim", tint: TRIM, corners: [[-0.03, 11.46, 91.92], [2.73, 11.46, 91.92], [2.73, 11.46, 94.68], [-0.03, 11.46, 94.68]], facing: [0, -1, 0] }, // the eaves, seen from below
  );
  return shapes;
};
