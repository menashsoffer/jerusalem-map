// alley.ts: Old City market alley dressing for the Jerusalem map.
// Axes: along 0..length, out -wide/2..wide/2 (house walls at both ends), up from paving.
// Sizes are estimates from open-licence photos read 2026-12-31 (see answer notes);
// shop bay ~3 m, counter height ~0.95 m, awning edge ~2.35 m: all "הערכה".
// Clear way: below 2.4 m nothing reaches the middle 2.2 m (|out| >= 1.12).
import type { Rgb, Shape, Skin } from "./shapeList";

export interface AlleyPlan {
  length: number; // 12..60 m, one straight piece of the alley
  wide: number; // 3..7 m between the house walls
  cover: "open" | "arches" | "vault"; // open sky, stone arches across, or a roofed market
  seed: number; // same plan and seed = same alley
  detail: "low" | "high";
  /** Whether a house at least `tall` metres high stands behind this stretch of the side: for a shop, the foot of an arch or the end of a wire. */
  hasHouse?: (side: 1 | -1, from: number, to: number, tall: number) => boolean;
}

type ShopKind = "spices" | "textiles" | "ceramics" | "sweets" | "closed";

const STONE: Rgb = [0.62, 0.55, 0.44];
const STONE_DARK: Rgb = [0.48, 0.42, 0.34];
const TRIM: Rgb = [0.72, 0.65, 0.52];
const IRON: Rgb = [0.16, 0.18, 0.2];
const WOOD: Rgb = [0.36, 0.24, 0.14];
const LAMP: Rgb = [1, 0.78, 0.42];
const ROOM_WARM: Rgb = [0.55, 0.38, 0.22];
const ROOM_COOL: Rgb = [0.3, 0.34, 0.38];
const AWNINGS: readonly Rgb[] = [
  [0.55, 0.16, 0.12], [0.12, 0.3, 0.42], [0.16, 0.42, 0.3],
  [0.72, 0.52, 0.2], [0.45, 0.2, 0.38], [0.65, 0.6, 0.5],
];
const GOODS: Record<Exclude<ShopKind, "closed">, readonly Rgb[]> = {
  spices: [[0.72, 0.32, 0.08], [0.8, 0.55, 0.1], [0.5, 0.12, 0.08], [0.35, 0.45, 0.16]],
  textiles: [[0.62, 0.14, 0.2], [0.14, 0.28, 0.55], [0.75, 0.55, 0.16], [0.2, 0.5, 0.42]],
  ceramics: [[0.16, 0.35, 0.62], [0.75, 0.72, 0.66], [0.2, 0.55, 0.5], [0.62, 0.3, 0.16]],
  sweets: [[0.85, 0.68, 0.4], [0.7, 0.45, 0.2], [0.88, 0.8, 0.62], [0.55, 0.3, 0.42]],
};
const KINDS: readonly ShopKind[] = ["spices", "textiles", "ceramics", "sweets", "closed"];

// Deterministic PRNG (mulberry32): same seed, same alley.
function rng(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(rand: () => number, items: readonly T[]): T =>
  items[Math.min(items.length - 1, Math.floor(rand() * items.length))];

export function buildAlley(plan: AlleyPlan): Shape[] {
  const { length, wide, cover, detail } = plan;
  const high = detail === "high";
  const half = wide / 2;
  const rand = rng(plan.seed + length * 7 + Math.round(wide * 10));
  const shapes: Shape[] = [];
  const add = (shape: Shape): void => void shapes.push(shape);

  // Vertical face parallel to a house wall, visible from the middle.
  const wallFace = (a0: number, a1: number, up0: number, up1: number, out: number,
    skin: Skin, tint: Rgb): void => add({
    kind: "face", skin, tint, facing: [0, 0, out > 0 ? -1 : 1],
    corners: [[a0, up0, out], [a1, up0, out], [a1, up1, out], [a0, up1, out]],
  });
  // Sloped or flat face between two out positions (awning, counter top).
  const slopeFace = (a0: number, a1: number, upIn: number, outIn: number,
    upOut: number, outOut: number, skin: Skin, tint: Rgb): void => add({
    kind: "face", skin, tint, facing: [0, 1, outOut > 0 ? -0.4 : 0.4],
    corners: [[a0, upIn, outIn], [a1, upIn, outIn], [a1, upOut, outOut], [a0, upOut, outOut]],
  });
  const box = (a0: number, a1: number, o0: number, o1: number, bottom: number,
    top: number, skin: Skin, tint: Rgb): void => add({
    kind: "box", skin, tint, along: [a0, a1], out: [Math.min(o0, o1), Math.max(o0, o1)], bottom, top,
  });

  const bay = high ? 3.0 : 3.8;
  const bays = Math.max(2, Math.round(length / bay));
  const bayWide = length / bays;
  let shopIndex = 0;

  for (const side of [-1, 1] as const) {
    const wallOut = side * (half - 0.03); // shopfront just inside the house wall
    const stallOut = side * Math.max(1.12, half - 0.85); // counter front
    const hangOut = side * Math.max(1.28, half - 0.24); // hanging goods
    for (let i = 0; i < bays; i++, shopIndex++) {
      const a0 = i * bayWide + 0.14;
      const a1 = (i + 1) * bayWide - 0.14;
      const mid = (a0 + a1) / 2;
      const kind = KINDS[(shopIndex * 2 + Math.abs(plan.seed)) % KINDS.length];
      const awning = pick(rand, AWNINGS);
      const doorWide = Math.min(1.9, bayWide - 0.9);
      if (plan.hasHouse && !plan.hasHouse(side, a0, a1, 2.7)) continue; // a side lane or a yard

      // Shop threshold step along the wall, outside the walking way.
      const stepOut = side * Math.max(1.12, half - 0.9);
      wallFace(i * bayWide, (i + 1) * bayWide, 0, 0.07, stepOut, "rough", STONE_DARK);
      slopeFace(i * bayWide, (i + 1) * bayWide, 0.07, stepOut, 0.07, side * half, "rough", STONE_DARK);

      // Stone lintel and blank sign board (no text) above every shop.
      wallFace(a0 - 0.06, a1 + 0.06, 2.42, 2.72, wallOut, "trim", TRIM);
      wallFace(mid - 0.65, mid + 0.65, 2.78, 3.08, side * (half - 0.1), "sheet", awning);

      if (kind === "closed") {
        // Iron shutter, slightly proud of the wall, with a stone step.
        wallFace(mid - doorWide / 2, mid + doorWide / 2, 0.07, 2.42, side * (half - 0.12), "metal", IRON);
        if (high) for (let s = 1; s <= 3; s++)
          wallFace(mid - doorWide / 2, mid + doorWide / 2, 0.07 + s * 0.58, 0.14 + s * 0.58,
            side * (half - 0.16), "metal", [0.24, 0.26, 0.28]);
        continue;
      }

      // Open shop: lit room behind, folded iron doors at both jambs.
      wallFace(mid - doorWide / 2, mid + doorWide / 2, 0.07, 2.42, wallOut,
        "room", rand() < 0.7 ? ROOM_WARM : ROOM_COOL);
      for (const jamb of [-1, 1] as const)
        wallFace(mid + jamb * doorWide / 2 - 0.16, mid + jamb * doorWide / 2 + 0.16,
          0.07, 2.42, side * (half - 0.2), "metal", IRON);
      if (high) wallFace(mid - doorWide / 2 + 0.2, mid + doorWide / 2 - 0.2, 1.7, 2.3,
        side * (half - 0.08), "room", LAMP); // warm glow inside the shop

      // Awning sloping down toward the middle, edge above head height at the way.
      const awnOut = side * Math.max(1.15, half - 0.95);
      slopeFace(a0, a1, 2.38, awnOut, 2.72, wallOut, "sheet", awning);
      if (high) { // pale stripes on the awning
        const stripes = 4;
        for (let s = 0; s < stripes; s += 2) {
          const s0 = a0 + ((a1 - a0) * s) / stripes;
          const s1 = a0 + ((a1 - a0) * (s + 1)) / stripes;
          slopeFace(s0, s1, 2.4, awnOut, 2.74, wallOut, "sheet", [0.82, 0.78, 0.68]);
        }
      }

      // Counter: front and top faces; goods sit on top, clear of the way.
      wallFace(a0 + 0.1, a1 - 0.1, 0, 0.95, stallOut, "trim", WOOD);
      for (const [end, facing] of [[a0 + 0.1, -1], [a1 - 0.1, 1]] as const) add({
        kind: "face", skin: "trim", tint: WOOD, facing: [facing, 0, 0], corners: [[end, 0, stallOut], [end, 0, wallOut], [end, 0.95, wallOut], [end, 0.95, stallOut]],
      });
      slopeFace(a0 + 0.1, a1 - 0.1, 0.95, stallOut, 0.95, wallOut, "trim", [0.48, 0.34, 0.2]);
      const palette = GOODS[kind];
      const piles = 2;
      const room = half - Math.abs(stallOut); // depth of the counter, small in a narrow alley
      const heap = Math.min(0.2, room / 2 - 0.02);
      for (let p = 0; p < piles; p++) {
        const c = a0 + ((p + 0.5) * (a1 - a0)) / piles + (rand() - 0.5) * 0.2;
        const w = Math.min(0.42, (a1 - a0) / piles / 2 - 0.06);
        if (kind === "ceramics") {
          add({ // jar on the counter
            kind: "turned", skin: "trim", tint: pick(rand, palette),
            middle: [c, side * Math.max(1.3, half - 0.45)], sides: high ? 7 : 5,
            profile: [[0.14, 0.95], [0.17, 1.2], [0.1, 1.44]],
          });
        } else if (kind === "textiles") { // folded cloth
          const near = stallOut + side * room * 0.12;
          box(c - w, c + w, near, near + side * room * 0.6, 0.95, 1.08, "sheet", pick(rand, palette));
          if (high) box(c - w * 0.9, c + w * 0.8, near + side * room * 0.06, near + side * room * 0.54, 1.08, 1.2, "sheet", pick(rand, palette));
        } else for (const shift of high ? [-0.5, 0.5] : [0]) add({ // heaps of spices or sweets
          kind: "turned", skin: "sheet", tint: pick(rand, palette), sides: 6,
          middle: [c + shift * w, stallOut + side * room * 0.5], profile: [[heap, 0.95], [heap * 0.85, 1.02], [0, 0.95 + heap * 1.45]],
        });
      }

      // Hanging goods beside the door: cloth strips, or strings of wares.
      const strips = kind === "textiles" ? 3 : 1;
      for (let s = 0; s < strips; s++) {
        const c = a0 + 0.3 + s * 0.34 + rand() * 0.08;
        if (c > a1 - 0.25) break;
        wallFace(c - 0.13, c + 0.13, kind === "textiles" ? 1.45 : 1.7, 2.38,
          hangOut, "sheet", pick(rand, palette));
      }

      if (high && half >= 1.95) { // crates and a barrel by the counter, still clear of the way
        const crateOut = side * Math.max(1.3, half - 0.55);
        box(a1 - 0.62, a1 - 0.14, crateOut - side * 0.22, crateOut + side * 0.22, 0.07, 0.5, "trim", WOOD);
        if (rand() < 0.5) add({
          kind: "turned", skin: "trim", tint: WOOD, sides: 5,
          middle: [a0 + 0.32, side * Math.max(1.34, half - 0.5)],
          profile: [[0.2, 0.07], [0.26, 0.4], [0.2, 0.74]],
        });
      }
    }
  }

  // Stone arches across the alley; spacing depends on the cover.
  const archEvery = cover === "arches" ? 6 : cover === "open" ? 12 : 0;
  const archAt = (x: number, spring: number, rise: number): void => {
    if (plan.hasHouse && ([-1, 1] as const).some((side) => !plan.hasHouse?.(side, x - 0.35, x + 0.35, 3.4))) return; // an arch rests on two walls
    add({
      kind: "vault", skin: "ashlar", tint: STONE, from: [x - 0.28, 0], to: [x + 0.28, 0],
      half, spring, rise, steps: high ? 9 : 5,
    });
    for (const side of [-1, 1] as const) // corbels where the arch meets the walls
      wallFace(x - 0.3, x + 0.3, spring - 0.42, spring, side * (half - 0.32), "trim", TRIM);
  };
  if (archEvery > 0)
    for (let x = archEvery / 2; x < length; x += archEvery)
      archAt(x, 3.35, Math.min(1.5, wide * 0.3));

  if (cover === "vault") {
    // Continuous barrel roof (spring ~3.7 m, crown ~5.4 m: estimate), ribs,
    // and pale light patches under the crown standing in for roof openings.
    add({
      kind: "vault", skin: "ashlar", tint: STONE_DARK, from: [0, 0], to: [length, 0],
      half, spring: 3.7, rise: 1.7, steps: high ? 13 : 7,
    });
    for (let x = 3; x < length; x += 6) archAt(x, 3.62, 1.62);
    for (let x = 1.5; x + 1 < length; x += 3)
      slopeFace(x, x + 1, 5.18, -0.42, 5.18, 0.42, "lit", [0.95, 0.9, 0.75]);
  }

  // Hanging lamps over the middle, above the walking way.
  const lampEvery = high ? 3.6 : 6;
  const cordTop = cover === "vault" ? 5.1 : cover === "arches" ? 4.2 : 3.6;
  for (let x = lampEvery / 2; x < length - 0.2; x += lampEvery) {
    if (cover !== "vault" && plan.hasHouse && ([-1, 1] as const).some((side) => !plan.hasHouse?.(side, x - 0.1, x + 0.1, cordTop + 0.1))) continue; // the wire needs two walls
    for (const facing of [-1, 1]) add({ // cord, as a thin vertical face, seen from both ways
      kind: "face", skin: "metal", tint: IRON, facing: [facing, 0, 0],
      corners: [[x, 2.72, -0.02], [x, 2.72, 0.02], [x, cordTop, 0.02], [x, cordTop, -0.02]],
    });
    if (cover !== "vault") for (const facing of [-1, 1]) add({ // the wire across the alley that the lamp hangs from
      kind: "face", skin: "metal", tint: IRON, facing: [facing, 0, 0],
      corners: [[x, cordTop, -half], [x, cordTop, half], [x, cordTop + 0.03, half], [x, cordTop + 0.03, -half]],
    });
    box(x - 0.08, x + 0.08, -0.08, 0.08, 2.52, 2.72, "room", LAMP); // glowing lamp
    if (high) box(x - 0.13, x + 0.13, -0.13, 0.13, 2.72, 2.77, "metal", IRON); // lamp cap
  }

  return shapes;
}
