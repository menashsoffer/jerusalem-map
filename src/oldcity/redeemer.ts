import type { Opening, Rgb, Shape, Skin, Spot } from "./shapeList";

/**
 * Metres from ground (0) to the highest point of the Lutheran Church of the Redeemer bell tower
 * (tip of the cross atop the steep 4-sided stone pyramidal roof).
 * Sources:
 * - Parish site (evangelisch-in-jerusalem.org/en/erloeserkirche/): the highest arcade walkway is about 40 m above the ground.
 * - BibleWalks (biblewalks.com/redeemer/): 48 m, 7 floors. The author of this file also names a magazine of 1898 with 45.5 m, not checked here.
 * Chosen value: 48 m — upper arcade eaves at 40.0 m, stone pyramid to 46.6 m, finial & cross to 48.0 m.
 */
export const REDEEMER_TOP_M = 48;

/** The corner of the mapped outline, with "along" to the east and "out" to the south. */
export const REDEEMER_PLACE = { x: 1263.7, y: 761.3, z: 554.1, along: [1, 0], side: 1 } as const;
/** The ground that the church takes up: the aisles with the tower, the transept, the choir. */
export const REDEEMER_SOLID = [[-0.3, 25.8, 5.2, 18.8], [25.8, 34, 0.1, 24.1], [34, 41.3, 7.8, 16.8]] as const;

const STONE: Rgb = [0.74, 0.66, 0.52];
const TRIM: Rgb = [0.8, 0.73, 0.6];
const TILE: Rgb = [1, 0.86, 0.72];
const DOME: Rgb = [0.26, 0.27, 0.29];
const METAL: Rgb = [0.18, 0.18, 0.19];

const NAVE_N = 8.6, NAVE_S = 15.2, AISLE_N = 5.2, AISLE_S = 18.6, MID_OUT = 11.9;
const TR_W = 25.8, TR_E = 34, TR_N = 0.1, TR_S = 24.1;
// The map draws the tower as an outline of its own, 7.3 by 5.4 m, in the south-western corner. In a photo it is square and
// about as wide as its roof is high, so 6.2 m. It stands a little in front of the west wall.
const BODY_W = 0.2, TW_W = -0.15, TW_E = 6.05, TW_N = 12.6, TW_S = 18.8;

type V3 = readonly [number, number, number];
const quad = (skin: Skin, tint: Rgb, a: V3, b: V3, c: V3, d: V3, facing: V3): Shape =>
  ({ kind: "face", skin, tint, corners: [a, b, c, d], facing });
const tri = (skin: Skin, tint: Rgb, a: V3, b: V3, c: V3, facing: V3): Shape =>
  ({ kind: "face", skin, tint, corners: [a, b, c], facing });

function row(
  len: number, count: number, margin: number, sill: number, wide: number, tall: number,
  head: Opening["head"], fill: Opening["fill"] = "window",
): Opening[] {
  const out: Opening[] = [];
  const usable = len - 2 * margin;
  for (let i = 0; i < count; i++) {
    const at = count === 1 ? len / 2 : margin + (usable * (i + 0.5)) / count;
    out.push({ at, sill, wide, tall, head, deep: 0.26, fill });
  }
  return out;
}

function rectWalls(
  shapes: Shape[], a0: number, a1: number, o0: number, o1: number, bottom: number, top: number,
  op: { w?: Opening[]; e?: Opening[]; n?: Opening[]; s?: Opening[] },
): void {
  shapes.push(
    { kind: "wall", skin: "ashlar", tint: STONE, from: [a0, o1], to: [a0, o0], outer: [-1, 0], bottom, top, openings: op.w },
    { kind: "wall", skin: "ashlar", tint: STONE, from: [a1, o0], to: [a1, o1], outer: [1, 0], bottom, top, openings: op.e },
    { kind: "wall", skin: "ashlar", tint: STONE, from: [a0, o0], to: [a1, o0], outer: [0, -1], bottom, top, openings: op.n },
    { kind: "wall", skin: "ashlar", tint: STONE, from: [a1, o1], to: [a0, o1], outer: [0, 1], bottom, top, openings: op.s },
  );
}

function cross(shapes: Shape[], a: number, o: number, base: number, h: number): void {
  const arm = h * 0.32, t = 0.08;
  shapes.push(
    { kind: "box", skin: "metal", tint: METAL, along: [a - t, a + t], out: [o - t, o + t], bottom: base, top: base + h },
    { kind: "box", skin: "metal", tint: METAL, along: [a - t, a + t], out: [o - arm, o + arm], bottom: base + h * 0.62, top: base + h * 0.72 },
  );
}

function band(shapes: Shape[], pad: number, bottom: number, top: number): void {
  shapes.push({
    kind: "box", skin: "trim", tint: TRIM,
    along: [TW_W - pad, TW_E + pad], out: [TW_N - pad, TW_S + pad], bottom, top,
  }, quad("trim", TRIM, [TW_W - pad, bottom, TW_N - pad], [TW_E + pad, bottom, TW_N - pad], [TW_E + pad, bottom, TW_S + pad], [TW_W - pad, bottom, TW_S + pad], [0, -1, 0])); // a box has no underside
}

function buildTower(shapes: Shape[], high: boolean): void {
  const span = TW_E - TW_W;
  const sec: Opening["head"] = high ? "round" : "flat";

  // Lower shaft (0..21.8 m) with west entrance & upper paired arches
  const lowWin = row(span, 2, 1.0, 15.0, 1.3, 4.6, sec, "window");
  // The roof of the nave reaches up to 17.3 m on these two sides.
  const highWin = row(span, 2, 1.0, 18.3, 1.3, 3.0, sec, "window");
  const wLow: Opening[] = [{ at: span / 2, sill: 0, wide: 1.8, tall: 3.4, head: sec, deep: 0.26, fill: "wood" }, ...lowWin];
  rectWalls(shapes, TW_W, TW_E, TW_N, TW_S, 0, 21.8, { w: wLow, e: highWin, n: highWin, s: lowWin });
  band(shapes, 0.14, 21.8, 22.2);

  // Every storey starts where the one below ends, behind the band.
  // Middle shaft (21.8..30.3 m): centered round-arched window per face
  const midWin = row(span, 1, 1.5, 23.6, 1.8, 5.2, "round", "window");
  rectWalls(shapes, TW_W, TW_E, TW_N, TW_S, 21.8, 30.3, { w: midWin, e: midWin, n: midWin, s: midWin });
  band(shapes, 0.14, 30.3, 30.7);

  // Belfry story (30.3..36.1 m): paired round-arched belfry openings on all 4 faces
  const belfry = row(span, 2, 0.9, 31.3, 1.9, 4.1, "round", "dark");
  rectWalls(shapes, TW_W, TW_E, TW_N, TW_S, 30.3, 36.1, { w: belfry, e: belfry, n: belfry, s: belfry });
  band(shapes, 0.12, 36.1, 36.4);

  // Upper arcade viewing gallery (~40 m top, 36.1..40.3 m): 4 arches per face
  const arcade = row(span, 4, 0.7, 36.9, 0.95, 2.3, sec, "dark");
  rectWalls(shapes, TW_W, TW_E, TW_N, TW_S, 36.1, 40.3, { w: arcade, e: arcade, n: arcade, s: arcade });
  band(shapes, 0.18, 39.8, 40.3);

  // Steep 4-sided stone pyramidal roof (40.3..46.6 m) + finial & cross to 48.0 m
  const cx = (TW_W + TW_E) / 2, cy = (TW_N + TW_S) / 2;
  const peak: V3 = [cx, 46.6, cy];
  const w = TW_W - 0.15, e = TW_E + 0.15, n = TW_N - 0.15, s = TW_S + 0.15;
  shapes.push(
    tri("ashlar", TRIM, [w, 40.3, s], [w, 40.3, n], peak, [-0.85, 0.52, 0]),
    tri("ashlar", TRIM, [e, 40.3, n], [e, 40.3, s], peak, [0.85, 0.52, 0]),
    tri("ashlar", TRIM, [w, 40.3, n], [e, 40.3, n], peak, [0, 0.52, -0.85]),
    tri("ashlar", TRIM, [e, 40.3, s], [w, 40.3, s], peak, [0, 0.52, 0.85]),
    { kind: "box", skin: "trim", tint: TRIM, along: [cx - 0.22, cx + 0.22], out: [cy - 0.22, cy + 0.22], bottom: 46.4, top: 46.8 },
  );
  cross(shapes, cx, cy, 46.8, REDEEMER_TOP_M - 46.8);
}

function buildBody(shapes: Shape[], high: boolean): void {
  const sec: Opening["head"] = high ? "round" : "flat";
  const naveLen = TR_W - BODY_W; // 25.6 m
  const sAisleLen = TR_W - TW_E;
  const naveW = NAVE_S - NAVE_N; // 6.6 m
  const front = NAVE_S - (NAVE_N + TW_N) / 2; // middle of the part of the west wall that the tower leaves free

  // Western facade: central nave gable with western portal & round window + north aisle; the tower covers the rest
  shapes.push(
    {
      kind: "wall", skin: "ashlar", tint: STONE, from: [BODY_W, NAVE_S], to: [BODY_W, NAVE_N], outer: [-1, 0],
      bottom: 0, top: [[0, 15.2], [naveW / 2, 17.8], [naveW, 15.2]],
      openings: [
        { at: front, sill: 0, wide: 2.6, tall: 4.8, head: "round", deep: 0.26, fill: "wood" },
        { at: front, sill: 8.8, wide: 2.8, tall: 2.8, head: "round", deep: 0.26, fill: "window" },
      ],
    },
    {
      kind: "wall", skin: "ashlar", tint: STONE, from: [BODY_W, NAVE_N], to: [BODY_W, AISLE_N], outer: [-1, 0],
      bottom: 0, top: [[0, 10.6], [NAVE_N - AISLE_N, 9.0]],
      openings: [{ at: 1.7, sill: 2.6, wide: 1.1, tall: 2.6, head: sec, deep: 0.26, fill: "window" }],
    },
  );
  cross(shapes, BODY_W + 0.1, MID_OUT, 17.8, 1.3);

  // Tall nave clerestory (10.6..15.2 m) + gable roof (15.2..17.8 m)
  const clere = row(naveLen, 5, 1.2, 11.4, 1.2, 2.8, sec, "window"), clereSouth = row(sAisleLen, 4, 0.9, 11.4, 1.2, 2.8, sec, "window"); // the tower stands on the rest
  const trSpan = TR_E - TR_W, trMid = (TR_W + TR_E) / 2; // the roofs of nave and transept meet in valleys that end here
  shapes.push(
    { kind: "wall", skin: "ashlar", tint: STONE, from: [BODY_W, NAVE_N], to: [TR_W, NAVE_N], outer: [0, -1], bottom: 10.6, top: 15.2, openings: clere },
    { kind: "wall", skin: "ashlar", tint: STONE, from: [TR_W, NAVE_S], to: [TW_E, NAVE_S], outer: [0, 1], bottom: 10.6, top: 15.2, openings: clereSouth },
    quad("tiles", TILE, [BODY_W, 15.2, NAVE_N], [TR_W, 15.2, NAVE_N], [trMid, 17.8, MID_OUT], [BODY_W, 17.8, MID_OUT], [0, 0.78, -0.62]),
    quad("tiles", TILE, [TR_W, 15.2, NAVE_S], [BODY_W, 15.2, NAVE_S], [BODY_W, 17.8, MID_OUT], [trMid, 17.8, MID_OUT], [0, 0.78, 0.62]),
  );

  // Lower side aisles (0..9.0 m) + lean-to roofs (9.0..10.6 m); north wall includes Crusader portal
  const nAisle: Opening[] = [
    ...row(naveLen, 4, 1.4, 4.4, 1.1, 2.6, sec, "window"),
    { at: 12.8, sill: 0, wide: 2.2, tall: 3.6, head: "round", deep: 0.26, fill: "wood" },
  ];
  const sAisle = row(sAisleLen, 3, 1.4, 4.2, 1.1, 2.6, sec, "window");
  shapes.push(
    { kind: "wall", skin: "ashlar", tint: STONE, from: [BODY_W, AISLE_N], to: [TR_W, AISLE_N], outer: [0, -1], bottom: 0, top: 9.0, openings: nAisle },
    { kind: "wall", skin: "ashlar", tint: STONE, from: [TR_W, AISLE_S], to: [TW_E, AISLE_S], outer: [0, 1], bottom: 0, top: 9.0, openings: sAisle },
    quad("tiles", TILE, [BODY_W, 9.0, AISLE_N], [TR_W, 9.0, AISLE_N], [TR_W, 10.6, NAVE_N], [BODY_W, 10.6, NAVE_N], [0, 0.90, -0.43]),
    quad("tiles", TILE, [TR_W, 9.0, AISLE_S], [TW_E, 9.0, AISLE_S], [TW_E, 10.6, NAVE_S], [TR_W, 10.6, NAVE_S], [0, 0.90, 0.43]),
  );

  // Transept (along: 25.8..34, out: 0.1..24.1) + crossing drum & ribbed dome
  const trWin = row(trSpan, 2, 1.2, 7.6, 1.4, 3.6, sec, "window");
  shapes.push(
    { kind: "wall", skin: "ashlar", tint: STONE, from: [TR_W, TR_N], to: [TR_E, TR_N], outer: [0, -1], bottom: 0, top: [[0, 15.2], [trSpan / 2, 17.8], [trSpan, 15.2]], openings: trWin },
    { kind: "wall", skin: "ashlar", tint: STONE, from: [TR_E, TR_S], to: [TR_W, TR_S], outer: [0, 1], bottom: 0, top: [[0, 15.2], [trSpan / 2, 17.8], [trSpan, 15.2]] }, // a house stands against it
    { kind: "wall", skin: "ashlar", tint: STONE, from: [TR_W, TR_S], to: [TR_W, TR_N], outer: [-1, 0], bottom: 0, top: 15.2 },
    { kind: "wall", skin: "ashlar", tint: STONE, from: [TR_E, 7.8], to: [TR_E, 16.8], outer: [1, 0], bottom: 11, top: 15.2 }, // above the choir
    { kind: "wall", skin: "ashlar", tint: STONE, from: [TR_E, TR_N], to: [TR_E, 7.8], outer: [1, 0], bottom: 0, top: 15.2, openings: [{ at: 3.8, sill: 6.0, wide: 1.3, tall: 3.2, head: sec, deep: 0.26, fill: "window" }] },
    { kind: "wall", skin: "ashlar", tint: STONE, from: [TR_E, 16.8], to: [TR_E, TR_S], outer: [1, 0], bottom: 0, top: 15.2, openings: [{ at: 3.6, sill: 6.0, wide: 1.3, tall: 3.2, head: sec, deep: 0.26, fill: "window" }] },
    quad("tiles", TILE, [TR_W, 15.2, TR_S], [TR_W, 15.2, TR_N], [trMid, 17.8, TR_N], [trMid, 17.8, TR_S], [-0.52, 0.85, 0]),
    quad("tiles", TILE, [TR_E, 15.2, TR_N], [TR_E, 15.2, TR_S], [trMid, 17.8, TR_S], [trMid, 17.8, TR_N], [0.52, 0.85, 0]),
    { kind: "turned", skin: "ashlar", tint: TRIM, middle: [trMid, MID_OUT], sides: high ? 16 : 8, profile: [[3.3, 15.4], [3.3, 20.6], [3.45, 20.6], [3.45, 21.0], [3.0, 21.0]] },
    { kind: "turned", skin: "metal", tint: DOME, middle: [trMid, MID_OUT], sides: high ? 24 : 12, profile: [[3.15, 21.0], [3.05, 22.1], [2.65, 23.1], [1.95, 23.95], [1.0, 24.5], [0.0, 24.75]] },
  );
  cross(shapes, trMid, MID_OUT, 24.75, 1.35);

  // Eastern choir (34..38.0) + semicircular apse (center 38.0, 12.3, radius 3.3 m)
  const choirN = 7.8, choirS = 16.8, apseC: Spot = [38.0, 12.3], apseR = 3.3, ridge = TR_E - 0.65; // the ridge runs into the roof of the transept
  shapes.push(
    { kind: "wall", skin: "ashlar", tint: STONE, from: [TR_E, choirN], to: [38.0, choirN], outer: [0, -1], bottom: 0, top: 13.4, openings: [{ at: 1.8, sill: 5.5, wide: 1.2, tall: 3.0, head: sec, deep: 0.26, fill: "window" }] },
    { kind: "wall", skin: "ashlar", tint: STONE, from: [38.0, choirS], to: [TR_E, choirS], outer: [0, 1], bottom: 0, top: 13.4, openings: [{ at: 1.8, sill: 5.5, wide: 1.2, tall: 3.0, head: sec, deep: 0.26, fill: "window" }] },
    { kind: "wall", skin: "ashlar", tint: STONE, from: [38.0, choirN], to: [38.0, choirS], outer: [1, 0], bottom: 0, top: [[0, 13.4], [(choirS - choirN) / 2, 15.6], [choirS - choirN, 13.4]] },
    quad("tiles", TILE, [TR_E, 13.4, choirN], [38.0, 13.4, choirN], [38.0, 15.6, apseC[1]], [ridge, 15.6, apseC[1]], [0, 0.89, -0.45]),
    quad("tiles", TILE, [38.0, 13.4, choirS], [TR_E, 13.4, choirS], [ridge, 15.6, apseC[1]], [38.0, 15.6, apseC[1]], [0, 0.89, 0.45]),
  );

  const segs = 5;
  const apex: V3 = [apseC[0], 13.8, apseC[1]];
  for (let i = 0; i < segs; i++) {
    const a0 = -Math.PI / 2 + (Math.PI * i) / segs;
    const a1 = -Math.PI / 2 + (Math.PI * (i + 1)) / segs;
    const am = (a0 + a1) / 2;
    const p0: Spot = [apseC[0] + apseR * Math.cos(a0), apseC[1] + apseR * Math.sin(a0)];
    const p1: Spot = [apseC[0] + apseR * Math.cos(a1), apseC[1] + apseR * Math.sin(a1)];
    const chord = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    shapes.push(
      {
        kind: "wall", skin: "ashlar", tint: STONE, from: p0, to: p1, outer: [Math.cos(am), Math.sin(am)], bottom: 0, top: 12.2,
        openings: i >= 1 && i <= 3 ? [{ at: chord / 2, sill: 5.0, wide: 0.95, tall: 2.8, head: "round", deep: 0.26, fill: "window" }] : undefined,
      },
      tri("tiles", TILE, [p0[0], 12.2, p0[1]], [p1[0], 12.2, p1[1]], apex, [Math.cos(am) * 0.45, 0.89, Math.sin(am) * 0.45]),
    );
  }
}

export function buildRedeemer(detail: "low" | "high"): Shape[] {
  const shapes: Shape[] = [];
  const high = detail === "high";
  buildTower(shapes, high);
  buildBody(shapes, high);
  // The walls above name the direction that they face. The list wants a spot in front of them.
  return shapes.map((shape) => (shape.kind === "wall" ? { ...shape, outer: [shape.from[0] + shape.outer[0], shape.from[1] + shape.outer[1]] as const } : shape));
}
