import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Matrix4, Shape, Vector2 } from "three";
import type { CabinShape } from "./cabinShapes";
import { FRONT_LIGHT, GLASS, TRIM } from "./carBody";
import { Model, type Look } from "./parts";

/**
 * The white tram that has run on Jaffa Road since February 2025: CAF Urbos 100, 33.1 m in five sections, always two coupled.
 * Sizes and sources: docs/tram.md. The look follows a photograph in the public domain; operator marks are left out.
 */
export type TramSection = "cab" | "long" | "short";

const SECTION_M: Record<TramSection, number> = { cab: 8, long: 5.9, short: 4.1 };
const JOINT_M = 0.3;
const COUPLING_M = 0.7;
const WIDTH_M = 2.65;
export const WIRE_M = 5.75;

/** Where each section of a coupled pair stands: metres from the front to its middle. */
export const TRAM_PAIR: readonly { kind: TramSection; behind: number; isTurned: boolean; hasPantograph: boolean }[] = [0, 1].flatMap((unit) => {
  let at = unit * (33.1 + COUPLING_M);
  return (["cab", "long", "short", "long", "cab"] as const).map((kind, i) => {
    const behind = at + SECTION_M[kind] / 2;
    at += SECTION_M[kind] + JOINT_M;
    return { kind, behind, isTurned: i === 4, hasPantograph: i === 1 };
  });
});
export const TRAM_LENGTH_M = 33.1 * 2 + COUPLING_M;

const WHITE: Look = { colour: "#eceeee", shine: 0.62 };
const ROOF: Look = { colour: "#c4c8ca", shine: 0.4 };
const MASK: Look = { colour: "#0c0f12", shine: 0.96 };
const SEAM: Look = { colour: "#5d6367", shine: 0.4 };
const RUBBER: Look = { colour: "#26282a", shine: 0.1 };
const ORANGE: Look = { colour: "#ff9b2e", shine: 0.5, glow: 2 };
const STEEL: Look = { colour: "#3c4144", shine: 0.5 };

/** Half the width at each height: straight walls that lean in above the windows. */
const SIDE: readonly (readonly [y: number, half: number])[] = [[0.3, 1.24], [0.5, 1.31], [0.9, 1.325], [2.55, 1.325], [2.85, 1.27], [3.15, 1.12], [3.35, 0.86], [3.42, 0.6]];
const ROOF_FROM_M = 2.85;
const halfAt = (y: number): number => {
  for (let i = 1; i < SIDE.length; i++) {
    const [low, a] = SIDE[i - 1], [high, b] = SIDE[i];
    if (y <= high) return a + ((b - a) * Math.max(0, y - low)) / (high - low);
  }
  return SIDE[SIDE.length - 1][1];
};

/** The part of the body between two heights, from one x to another. */
function shell(from: number, to: number, low: number, high: number): BufferGeometry {
  const heights = [low, ...SIDE.map(([y]) => y).filter((y) => y > low && y < high), high];
  const outline = new Shape([...heights.map((y) => new Vector2(halfAt(y), y)), ...heights.reverse().map((y) => new Vector2(-halfAt(y), y))]);
  // The outline lies in z and y and is drawn out along x.
  return new ExtrudeGeometry(outline, { depth: to - from, bevelEnabled: false }).applyMatrix4(new Matrix4().makeRotationY(Math.PI / 2).setPosition(from, 0, 0));
}

/** How far the nose stands back at each height, seen from the side. */
const NOSE: readonly (readonly [y: number, back: number])[] = [[0.3, 0.3], [0.5, 0.1], [0.8, 0], [1.15, 0.04], [2, 0.42], [2.7, 0.92], [3.1, 1.4], [3.32, 1.95], [3.42, 2.5]];
const noseBack = (y: number): number => {
  for (let i = 1; i < NOSE.length; i++) {
    const [low, a] = NOSE[i - 1], [high, b] = NOSE[i];
    if (y <= high) return a + ((b - a) * (y - low)) / (high - low);
  }
  return NOSE[NOSE.length - 1][1];
};
/** Seen from above the nose is round. */
const ROUND_M = 1.15;
const noseX = (tip: number, y: number, z: number): number => tip - noseBack(y) - ROUND_M * (1 - (1 - Math.min(1, Math.abs(z) / halfAt(y)) ** 2.7) ** (1 / 2.7));

/** A sheet of points, `across` by `up`, facing forward. */
function sheet(across: number, up: number, at: (i: number, k: number) => readonly [number, number, number]): BufferGeometry {
  const position: number[] = [], index: number[] = [];
  for (let k = 0; k <= up; k++) for (let i = 0; i <= across; i++) position.push(...at(i / across, k / up));
  for (let k = 0; k < up; k++) {
    for (let i = 0; i < across; i++) {
      const a = k * (across + 1) + i, b = a + 1, c = a + across + 1;
      index.push(a, c, b, b, c, c + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Heights at which the nose bends, so the sheet follows it. */
const steps = (low: number, high: number, count: number) => (share: number): number => low + (high - low) * (Math.round(share * count) / count);

const SILL_M = 1.12;
const WINDOW_TOP_M = 2.46;
const DOOR_M = { floor: 0.36, height: 2.16, wide: 1.34 };
const CAB_WALL_M = SECTION_M.cab / 2 - 2.75;
const SEAT: Look = { colour: "#2c4a66", shine: 0.1, glow: 0.35 };
const FLOOR: Look = { colour: "#4d5357", shine: 0.2, glow: 0.35 };
const CEILING: Look = { colour: "#d8dad8", glow: 0.9 };
const PANEL: Look = { colour: "#8d979c", shine: 0.2, glow: 0.2 };
const HANDLE: Look = { colour: "#d9a51e", shine: 0.5, glow: 0.3 };

/** Where the walls of a section are open: windows from x to x, and the middle of each door. */
const OPENINGS: Record<TramSection, { windows: readonly (readonly [from: number, to: number])[]; doors: readonly number[] }> = {
  cab: { windows: [[-SECTION_M.cab / 2 + 0.25, CAB_WALL_M - 1.55]], doors: [CAB_WALL_M - 0.85] },
  long: { windows: [[-2.75, -2.45], [-1.05, 1.05], [2.45, 2.75]], doors: [-1.75, 1.75] },
  short: { windows: [[-SECTION_M.short / 2 + 0.4, SECTION_M.short / 2 - 0.4]], doors: [] },
};
/** Seats stand in pairs along both walls; people without one stand in the middle. */
const benches = (...rows: readonly number[]): CabinShape["seats"] => rows.flatMap((x, i) => [-0.85, 0.85].map((z) => ({ x, z, isStanding: false, turn: i % 2 === 0 ? 0 : Math.PI })));
const standing = (...rows: readonly number[]): CabinShape["seats"] => rows.map((x, i) => ({ x, z: i % 2 === 0 ? -0.2 : 0.25, isStanding: true, turn: 1.4 + i * 2.1 }));
const SEATS: Record<TramSection, CabinShape["seats"]> = {
  cab: [...benches(-3.3, -2.5, -1.7, -0.9), ...standing(-2.1, -1.2)], long: [...benches(-0.6, 0.5), ...standing(0, 0.85)], short: [...benches(-1.2, -0.4, 0.4, 1.2), ...standing(-0.8, 0.8)],
};
/** What opens and who sits in each section, for `cabins.ts` and `boarding.ts`. */
export const TRAM_CABINS = Object.fromEntries((["cab", "long", "short"] as const).map((kind): [TramSection, CabinShape] => [kind, {
  floor: DOOR_M.floor,
  doors: OPENINGS[kind].doors.flatMap((x) => [-1, 1].map((side) => ({ x, z: side * 1.312, y: DOOR_M.floor, wide: DOOR_M.wide, high: DOOR_M.height }))),
  panes: OPENINGS[kind].windows.map(([from, to]) => ({ x: (from + to) / 2, y: SILL_M, z: 0, long: to - from, high: WINDOW_TOP_M - SILL_M, wide: WIDTH_M - 0.03 })),
  seats: SEATS[kind],
}])) as Record<TramSection, CabinShape>;

/** Walls, roof, floor and the rubber joint at both ends, for a section from `from` to `to`. Its windows and doors are open. */
function body(kind: TramSection, from: number, to: number, joints: readonly number[]): Model {
  const { windows, doors } = OPENINGS[kind], half = DOOR_M.wide / 2, model = new Model();
  const gaps = [...windows.map(([a, b]) => ({ a, b, isDoor: false })), ...doors.map((x) => ({ a: x - half, b: x + half, isDoor: true }))].sort((one, other) => one.a - other.a);
  let at = from;
  for (const { a, b, isDoor } of gaps) {
    if (a - at > 0.01) model.add(shell(at, a, 0.3, ROOF_FROM_M), WHITE);
    if (isDoor) model.box((a + b) / 2, 0.3, 0, b - a, DOOR_M.floor - 0.3, WIDTH_M - 0.1, FLOOR).add(shell(a, b, 2.52, ROOF_FROM_M), WHITE);
    else model.add(shell(a, b, 0.3, SILL_M), WHITE).add(shell(a, b, WINDOW_TOP_M, ROOF_FROM_M), WHITE).box((a + b) / 2, SILL_M, 0, b - a, 0.012, WIDTH_M - 0.16, FLOOR);
    // What one sees of the inside beside a door or a window, and a pole to hold on to.
    const low = isDoor ? DOOR_M.floor : SILL_M;
    for (const x of [a + 0.012, b - 0.012]) model.box(x, low, 0, 0.024, WINDOW_TOP_M - low, WIDTH_M - 0.12, PANEL);
    if (isDoor) model.pole((a + b) / 2, low, 0, WINDOW_TOP_M - low, 0.025, 0.025, HANDLE, 5);
    model.box((a + b) / 2, WINDOW_TOP_M - 0.03, 0, b - a, 0.03, 1.6, CEILING);
    at = b;
  }
  if (to - at > 0.01) model.add(shell(at, to, 0.3, ROOF_FROM_M), WHITE);
  for (const { x, z, isStanding, turn } of SEATS[kind]) if (!isStanding) model.box(x - Math.cos(turn) * 0.24, SILL_M, z, 0.07, 0.3, 0.74, SEAT);
  model.add(shell(from + 0.12, to - 0.12, ROOF_FROM_M, 3.42), ROOF).box((from + to) / 2, 0.08, 0, to - from - 0.3, 0.24, 2.1, TRIM);
  for (const x of joints) model.add(shell(x - 0.18, x + 0.18, 0.4, 3.2), RUBBER, new Matrix4().makeScale(1, 1, 0.94));
  // Seams between the covers on the roof, and the line above the windows.
  for (let x = from + 1.4; x < to - 0.6; x += 1.45) model.add(shell(x - 0.015, x + 0.015, ROOF_FROM_M, 3.42), SEAM, new Matrix4().makeScale(1, 1.004, 1.006));
  return model.add(shell(from + 0.05, to - 0.05, 2.56, 2.59), SEAM, new Matrix4().makeScale(1, 1, 1.005));
}

function cab(isNear: boolean): BufferGeometry {
  const half = SECTION_M.cab / 2, wallTo = CAB_WALL_M, model = body("cab", -half, wallTo, [-half - 0.1]);
  const across = isNear ? 18 : 8, up = isNear ? 16 : 7;
  // The white shell of the nose, from wall to wall.
  const height = steps(0.3, 3.42, up);
  model.add(sheet(across + 2, up, (share, high) => {
    const y = height(high), i = Math.round(share * (across + 2));
    if (i === 0 || i === across + 2) return [wallTo, y, i === 0 ? -halfAt(y) : halfAt(y)];
    const z = Math.sin(((i - 1) / across - 0.5) * Math.PI) * halfAt(y);
    return [noseX(half, y, z), y, z];
  }), WHITE).box(wallTo + 0.1, 3.36, 0, 1.2, 0.05, 1.1, ROOF);
  // The black front, narrow at the bottom like a smile, in one piece from the lights to the roof.
  const mask = steps(0.5, 3.38, up), wide = (y: number): number => Math.min(halfAt(y) * 0.86, 0.45 + Math.sqrt(Math.max(0, y - 0.5)) * 1.05);
  model.add(sheet(across, up, (share, high) => {
    const y = mask(high), z = (share * 2 - 1) * wide(y);
    return [noseX(half, y, z) + (isNear ? 0.025 : 0.07), y + 0.012, z];
  }), MASK);
  model.box(wallTo + 0.2, 0.08, 0, 3.4, 0.24, 1.9, TRIM);
  for (const side of [-1, 1]) {
    for (const [y, z] of [[0.98, 0.86], [0.8, 0.72]]) model.box(noseX(half, y, z) + 0.02, y, z * side, 0.06, 0.1, 0.13, FRONT_LIGHT);
    // The side window of the cab, its front edge along the slope, and the camera that serves as a mirror.
    const pane = [[wallTo + 0.12, 1.12], [wallTo + 1.28, 1.12], [wallTo + 0.86, 2.42], [wallTo + 0.12, 2.42]] as const;
    const shape = new ExtrudeGeometry(new Shape(pane.map(([x, y]) => new Vector2(x, y))), { depth: 0.02, bevelEnabled: false });
    model.add(shape, GLASS, new Matrix4().makeTranslation(0, 0, side > 0 ? halfAt(1.5) - 0.004 : -halfAt(1.5) - 0.016)).box(wallTo + 0.55, 2.62, side * 1.4, 0.16, 0.14, 0.2, STEEL);
  }
  model.box(noseX(half, 2.72, 0) + 0.01, 2.7, 0, 0.05, 0.09, 0.95, ORANGE);
  return model.build();
}

function long(): BufferGeometry {
  const half = SECTION_M.long / 2;
  return body("long", -half, half, [-half - 0.1, half + 0.1]).build();
}

function short(isNear: boolean): BufferGeometry {
  const half = SECTION_M.short / 2, model = body("short", -half, half, [-half - 0.1, half + 0.1]);
  if (isNear) model.box(0, SILL_M, 0, 0.05, 1.34, WIDTH_M + 0.03, TRIM).box(0, 0.62, 0, 2.6, 0.02, WIDTH_M + 0.012, SEAM);
  return model.build();
}

/** One arm folded up from the roof to the wire. */
function pantograph(): BufferGeometry {
  const bar = (model: Model, x1: number, y1: number, x2: number, y2: number, z: number, thick: number): Model => {
    const length = Math.hypot(x2 - x1, y2 - y1), at = new Matrix4().makeTranslation((x1 + x2) / 2, (y1 + y2) / 2, z).multiply(new Matrix4().makeRotationZ(Math.atan2(y2 - y1, x2 - x1)));
    return model.add(new Model().box(0, -thick / 2, 0, length, thick, thick, STEEL).build().deleteAttribute("look").deleteAttribute("color"), STEEL, at);
  };
  const model = new Model().box(0, 3.4, 0, 1.5, 0.14, 1, STEEL), top = WIRE_M - 0.06;
  bar(model, 0.6, 3.5, -0.75, 4.55, 0, 0.09);
  for (const z of [-0.28, 0.28]) bar(model, -0.75, 4.55, 0.35, top, z, 0.045);
  for (const x of [0.22, 0.48]) model.box(x, top, 0, 0.05, 0.05, 1.5, STEEL);
  for (const z of [-0.8, 0.8]) model.box(0.35, top - 0.07, z, 0.3, 0.07, 0.04, STEEL);
  return model.build();
}

export const tramModels = (quality: "high" | "low"): Record<TramSection | "pantograph", BufferGeometry> => {
  const isNear = quality === "high";
  return { cab: cab(isNear), long: long(), short: short(isNear), pantograph: pantograph() };
};
