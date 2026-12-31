import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from "three";
import type { Building } from "../data/cityData";
import { BAY_M, STOREY_M } from "./facadePaint";
import { windowsTopOf, kindNumber, type Stretch, type Unit } from "./groundFloor";
import { SHUT } from "./shopGlass";
import { SIGNS } from "./shopKinds";
import { SIGN_SHAPE } from "./shopPaint";

const PARAPET_M = 0.9;
const PARAPET_THICKNESS_M = 0.35;
const EAVES_M = 0.45;
/** How deep shop windows lie in the wall, and how wide the stone between two shops is. */
const RECESS_M = 0.3;
const PIER_M = 0.22;
const SIGN_M = { tall: 0.5, thick: 0.12 };
/** The band of stone under the parapet that throws a line of shade. */
const CORNICE_M = { tall: 0.22, out: 0.16 };

/** Growing vertex lists for one material in one part of the city. */
export class Sheet {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly uv: number[] = [];
  /** Built-in shade per vertex: darker at the foot of a wall. */
  readonly shade: number[] = [];
  readonly owner: number[] = [];
  readonly index: number[] = [];

  get isEmpty(): boolean { return this.index.length === 0; }

  vertex(x: number, y: number, z: number, normal: readonly number[], u: number, v: number, shade: number, owner: number): number {
    this.position.push(x, y, z);
    this.normal.push(normal[0], normal[1], normal[2]);
    this.uv.push(u, v);
    this.shade.push(shade);
    this.owner.push(owner);
    return this.owner.length - 1;
  }

  toGeometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.position, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute("color", new Float32BufferAttribute(new Float32Array(this.shade.length * 3), 3));
    geometry.setIndex(this.index);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** Shop windows also carry the numbers that shopGlass.ts reads. */
export class ShopSheet extends Sheet {
  readonly shop: number[] = [];

  override toGeometry(): BufferGeometry {
    return super.toGeometry().setAttribute("shop", new Float32BufferAttribute(this.shop, 4));
  }
}

export interface BuildingSheets { wall: Sheet; plain: Sheet; shopfront: ShopSheet; signs: Sheet; flatRoof: Sheet; redTileRoof: Sheet }

/** One vertical face. `u` is centred on the wall so that windows sit evenly; `v` is metres above the street. */
function addWall(
  sheet: Sheet, owner: number, a: readonly [number, number], b: readonly [number, number],
  bottom: number, top: number, street: number, shades: readonly [number, number], inward = false,
): void {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  if (length < 0.05 || top <= bottom) return;
  const flip = inward ? -1 : 1;
  const normal = [(dz / length) * flip, 0, (-dx / length) * flip];
  // Short walls show only the stone between two windows; longer ones hold whole bays.
  const bays = Math.floor(length / BAY_M);
  const from = bays === 0 ? -length / 2 : (bays * BAY_M - length) / 2;
  const add = (point: readonly [number, number], y: number, u: number, shade: number): number =>
    sheet.vertex(point[0], y, point[1], normal, u, y - street, shade, owner);
  const lowA = add(a, bottom, from, shades[0]), lowB = add(b, bottom, from + length, shades[0]);
  const topA = add(a, top, from, shades[1]), topB = add(b, top, from + length, shades[1]);
  if (inward) sheet.index.push(lowA, lowB, topA, topA, lowB, topB);
  else sheet.index.push(lowA, topA, lowB, lowB, topA, topB);
}

const pointAt = (ring: Float32Array, i: number): [number, number] => [ring[i % ring.length], ring[(i + 1) % ring.length]];

function addFlatRoof(sheet: Sheet, owner: number, building: Building, y: number, shade: number): void {
  const toVectors = (ring: Float32Array): Vector2[] =>
    Array.from({ length: ring.length / 2 }, (_, i) => new Vector2(ring[i * 2], ring[i * 2 + 1]));
  const contour = toVectors(building.ring), holes = building.holes.map(toVectors);
  const start = sheet.owner.length;
  for (const point of [contour, ...holes].flat()) sheet.vertex(point.x, y, point.y, [0, 1, 0], point.x, point.y, shade, owner);
  for (const [a, b, c] of ShapeUtils.triangulateShape(contour, holes)) {
    const [p, q, r] = [a, b, c].map((i) => [sheet.position[(start + i) * 3], sheet.position[(start + i) * 3 + 2]]);
    const facesUp = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]) < 0;
    sheet.index.push(start + a, start + (facesUp ? b : c), start + (facesUp ? c : b));
  }
}

/** Pitched roof over a rectangle: two long slopes and two hipped ends. */
function addHipRoof(sheet: Sheet, owner: number, corners: Float32Array, eaves: number): void {
  const p = [0, 2, 4, 6].map((i) => pointAt(corners, i));
  const long = [p[1][0] - p[0][0], p[1][1] - p[0][1]], short = [p[2][0] - p[1][0], p[2][1] - p[1][1]];
  const longM = Math.hypot(long[0], long[1]), shortM = Math.hypot(short[0], short[1]);
  const grow = (corner: number[], alongLong: number, alongShort: number): [number, number, number] => [
    corner[0] + (long[0] / longM) * alongLong * EAVES_M + (short[0] / shortM) * alongShort * EAVES_M,
    eaves,
    corner[1] + (long[1] / longM) * alongLong * EAVES_M + (short[1] / shortM) * alongShort * EAVES_M,
  ];
  const [a, b, c, d] = [grow(p[0], -1, -1), grow(p[1], 1, -1), grow(p[2], 1, 1), grow(p[3], -1, 1)];
  const inset = Math.min(shortM / 2 / longM, 0.5), rise = Math.min(shortM * 0.29, 4.5);
  const ridge = (share: number): [number, number, number] => [
    p[0][0] + long[0] * share + short[0] / 2, eaves + rise, p[0][1] + long[1] * share + short[1] / 2,
  ];
  const near = ridge(inset), far = ridge(1 - inset);
  for (const face of [[a, b, far, near], [b, c, far], [c, d, near, far], [d, a, near]]) addSlope(sheet, owner, face);
}

function addSlope(sheet: Sheet, owner: number, face: readonly (readonly [number, number, number])[]): void {
  const [a, b] = face, tip = face[face.length - 1];
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], at = [tip[0] - a[0], tip[1] - a[1], tip[2] - a[2]];
  let normal = [ab[1] * at[2] - ab[2] * at[1], ab[2] * at[0] - ab[0] * at[2], ab[0] * at[1] - ab[1] * at[0]];
  const flipped = normal[1] < 0;
  const size = Math.hypot(normal[0], normal[1], normal[2]) || 1;
  normal = normal.map((value) => (value / size) * (flipped ? -1 : 1));
  const along = Math.hypot(ab[0], ab[2]) || 1;
  const ids = face.map((point) => {
    const u = ((point[0] - a[0]) * ab[0] + (point[2] - a[2]) * ab[2]) / along;
    const across = Math.abs((point[0] - a[0]) * ab[2] - (point[2] - a[2]) * ab[0]) / along;
    return sheet.vertex(point[0], point[1], point[2], normal, u, Math.hypot(across, point[1] - a[1]), 1, owner);
  });
  for (let i = 2; i < ids.length; i++) {
    if (flipped) sheet.index.push(ids[0], ids[i], ids[i - 1]);
    else sheet.index.push(ids[0], ids[i - 1], ids[i]);
  }
}

type Point = readonly [x: number, y: number, z: number];

/** One flat face. Corners run from the lower left to the upper left, seen from the front; `uv` follows them. */
function addFace(sheet: Sheet, owner: number, corners: readonly [Point, Point, Point, Point], normal: readonly number[], uv: readonly (readonly [number, number])[], shade: number): void {
  const [a, b, c, d] = corners.map(([x, y, z], i) => sheet.vertex(x, y, z, normal, uv[i][0], uv[i][1], shade, owner));
  sheet.index.push(a, b, c, a, c, d);
}

/** A wall that looks onto a street, stretch by stretch: stone, shops and doors below, painted storeys above. */
function addStreetWall(sheets: BuildingSheets, owner: number, a: readonly [number, number], b: readonly [number, number], stretches: readonly Stretch[], bottom: number, windowsTop: number, street: number): void {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length, normal = [dz, 0, -dx];
  const margin = (length - Math.floor(length / BAY_M) * BAY_M) / 2;
  const at = (along: number, y: number, inwards = 0): Point => [a[0] + dx * along - dz * inwards, y, a[1] + dz * along + dx * inwards];
  // Seen from the street the wall runs from right to left, so the left end is the far one.
  const stone = (sheet: Sheet, from: number, to: number, low: number, high: number, shade: number): void => {
    if (to - from < 0.01 || high - low < 0.01) return;
    const [u0, u1, v0, v1] = [from - margin, to - margin, low - street, high - street];
    addFace(sheet, owner, [at(to, low), at(from, low), at(from, high), at(to, high)], normal, [[u1, v0], [u0, v0], [u0, v1], [u1, v1]], shade);
  };
  for (const { from, to, windowsFrom, unit } of stretches) {
    stone(sheets.wall, from, to, windowsFrom, windowsTop, 1);
    if (!unit) { stone(sheets.plain, from, to, bottom, windowsFrom, 0.97); continue; }
    const middle = (unit.x - a[0]) * dx + (unit.z - a[1]) * dz, isDoor = unit.sign === null, half = isDoor ? 0.72 : unit.wide / 2 - PIER_M;
    const [right, left] = [middle - half, middle + half], { floor, opening } = unit;
    stone(sheets.plain, from, right, bottom, windowsFrom, 0.97);
    stone(sheets.plain, left, to, bottom, windowsFrom, 0.97);
    stone(sheets.plain, right, left, bottom, floor, 0.9);
    stone(sheets.plain, right, left, opening, windowsFrom, 0.97);
    const deep = [[0, 0], [RECESS_M, 0], [RECESS_M, opening - floor], [0, opening - floor]] as const;
    addFace(sheets.plain, owner, [at(right, floor, RECESS_M), at(right, floor), at(right, opening), at(right, opening, RECESS_M)], [dx, 0, dz], deep, 0.82);
    addFace(sheets.plain, owner, [at(left, floor), at(left, floor, RECESS_M), at(left, opening, RECESS_M), at(left, opening)], [-dx, 0, -dz], deep, 0.82);
    addFace(sheets.plain, owner, [at(left, opening, RECESS_M), at(right, opening, RECESS_M), at(right, opening), at(left, opening)], [0, -1, 0], [[left, 0], [right, 0], [right, RECESS_M], [left, RECESS_M]], 0.7);
    addFace(sheets.plain, owner, [at(left, floor), at(right, floor), at(right, floor, RECESS_M), at(left, floor, RECESS_M)], [0, 1, 0], [[left, 0], [right, 0], [right, RECESS_M], [left, RECESS_M]], 0.95);
    addPane(sheets.shopfront, owner, unit, [at(left, floor, RECESS_M), at(right, floor, RECESS_M), at(right, opening, RECESS_M), at(left, opening, RECESS_M)], normal);
    if (isDoor) {
      // A lintel and a step mark the way in.
      addBeam(sheets.plain, owner, at, middle - half - 0.14, middle + half + 0.14, opening, 0.24, 0.07, [dx, dz], 1.12);
    } else {
      addSign(sheets.signs, owner, unit, at, right, left, [dx, dz]);
    }
  }
}

function addPane(sheet: ShopSheet, owner: number, { kind, isShut, luck, floor, opening }: Unit, corners: readonly [Point, Point, Point, Point], normal: readonly number[]): void {
  const wide = Math.hypot(corners[1][0] - corners[0][0], corners[1][2] - corners[0][2]), tall = opening - floor;
  addFace(sheet, owner, corners, normal, [[0, 0], [wide, 0], [wide, tall], [0, tall]], 1);
  for (let corner = 0; corner < 4; corner++) sheet.shop.push(wide, tall, kindNumber(kind) + (isShut ? SHUT : 0), luck);
}

/** A long block that stands out of the wall: front, top, bottom and both ends. */
function addBeam(sheet: Sheet, owner: number, at: (along: number, y: number, inwards?: number) => Point, from: number, to: number, low: number, tall: number, out: number, [dx, dz]: readonly [number, number], shade: number, hasEnds = true): void {
  const high = low + tall, long = [[to, 0], [from, 0], [from, tall], [to, tall]] as const, flat = [[to, 0], [from, 0], [from, out], [to, out]] as const, end = [[0, 0], [out, 0], [out, tall], [0, tall]] as const;
  addFace(sheet, owner, [at(to, low, -out), at(from, low, -out), at(from, high, -out), at(to, high, -out)], [dz, 0, -dx], long, shade);
  addFace(sheet, owner, [at(to, high, -out), at(from, high, -out), at(from, high), at(to, high)], [0, 1, 0], flat, shade);
  addFace(sheet, owner, [at(to, low), at(from, low), at(from, low, -out), at(to, low, -out)], [0, -1, 0], flat, shade * 0.75);
  if (!hasEnds) return;
  addFace(sheet, owner, [at(from, low, -out), at(from, low), at(from, high), at(from, high, -out)], [-dx, 0, -dz], end, shade * 0.9);
  addFace(sheet, owner, [at(to, low), at(to, low, -out), at(to, high, -out), at(to, high)], [dx, 0, dz], end, shade * 0.9);
}

/** The board over a shop. The words keep their proportions in the middle, and a wide shop has plain board on both sides of them. */
function addSign(sheet: Sheet, owner: number, { sign, opening, luck }: Unit, at: (along: number, y: number, inwards?: number) => Point, right: number, left: number, way: readonly [number, number]): void {
  if (sign === null) return;
  const rows = Math.ceil(SIGNS.length / 2), column = sign % 2, row = rows - 1 - Math.floor(sign / 2), start = sheet.owner.length;
  const trim = 0.1 + luck * 0.25, wide = left - right - trim * 2, low = opening + 0.1, high = low + SIGN_M.tall;
  addBeam(sheet, owner, at, right + trim, left - trim, low, SIGN_M.tall, SIGN_M.thick, way, 1);
  // Every face of the board shows the plain ground at the edge of the picture.
  const v0 = row / rows, v1 = (row + 1) / rows, inset = 0.04 / rows;
  for (let vertex = start; vertex < sheet.owner.length; vertex++) {
    sheet.uv[vertex * 2] = (column + 0.02) / 2;
    sheet.uv[vertex * 2 + 1] = (v0 + v1) / 2;
  }
  const half = Math.min(wide, SIGN_M.tall * SIGN_SHAPE) / 2, share = (half * 2) / (SIGN_M.tall * SIGN_SHAPE), middle = (left + right) / 2, out = -SIGN_M.thick - 0.012;
  const u0 = (column + 0.5 - share / 2) / 2, u1 = (column + 0.5 + share / 2) / 2;
  addFace(sheet, owner, [at(middle + half, low, out), at(middle - half, low, out), at(middle - half, high, out), at(middle + half, high, out)], [way[1], 0, -way[0]],
    [[u0, v0 + inset], [u1, v0 + inset], [u1, v1 - inset], [u0, v1 - inset]], 1);
}

export function addBuilding(sheets: BuildingSheets, building: Building, owner: number, streetWalls: ReadonlyMap<number, readonly Stretch[]>, hasCornice: boolean): void {
  const { ring, ground: street } = building;
  const bottom = building.base - 0.6;
  const roof = street + building.height;
  const top = building.hip ? roof : roof + PARAPET_M;
  // Windows fill whole storeys; the stone above and below them has none.
  const windowsTop = windowsTopOf(building);
  for (const [loop, isHole] of [[ring, false], ...building.holes.map((hole) => [hole, true] as const)] as const) {
    for (let i = 0; i < loop.length; i += 2) {
      const a = pointAt(loop, i), b = pointAt(loop, i + 2), length = Math.hypot(b[0] - a[0], b[1] - a[1]), stretches = isHole ? undefined : streetWalls.get(i / 2);
      if (length < BAY_M || building.height < STOREY_M) {
        addWall(sheets.plain, owner, a, b, bottom, top, street, [0.88, 1]);
      } else {
        if (stretches) addStreetWall(sheets, owner, a, b, stretches, bottom, windowsTop, street);
        else {
          addWall(sheets.plain, owner, a, b, bottom, street, street, [0.86, 0.88]);
          addWall(sheets.wall, owner, a, b, street, windowsTop, street, [0.9, 1]);
        }
        addWall(sheets.plain, owner, a, b, windowsTop, top, street, [1, 1]);
        if (hasCornice && stretches && !building.hip) {
          const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
          addBeam(sheets.plain, owner, (along, y, inwards = 0) => [a[0] + dx * along - dz * inwards, y, a[1] + dz * along + dx * inwards], 0, length, roof - CORNICE_M.tall, CORNICE_M.tall, CORNICE_M.out, [dx, dz], 1.06, false);
        }
      }
      if (!building.hip) addWall(sheets.flatRoof, owner, a, b, roof, top, street, [0.7, 0.95], true);
    }
  }
  addFlatRoof(sheets.flatRoof, owner, building, roof, 0.95);
  if (building.hip) addHipRoof(sheets.redTileRoof, owner, building.hip, roof);
  else addParapetCap(sheets.flatRoof, owner, ring, top);
}

/** The narrow top of the parapet, which catches the sun and draws the outline of the roof. */
function addParapetCap(sheet: Sheet, owner: number, ring: Float32Array, y: number): void {
  for (let i = 0; i < ring.length; i += 2) {
    const a = pointAt(ring, i), b = pointAt(ring, i + 2);
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    if (length < PARAPET_THICKNESS_M * 2) continue;
    const inX = (-dz / length) * PARAPET_THICKNESS_M, inZ = (dx / length) * PARAPET_THICKNESS_M;
    const up = [0, 1, 0];
    const ids = [[a[0], a[1]], [b[0], b[1]], [a[0] + inX, a[1] + inZ], [b[0] + inX, b[1] + inZ]]
      .map(([x, z]) => sheet.vertex(x, y, z, up, x, z, 1.12, owner));
    sheet.index.push(ids[0], ids[2], ids[1], ids[1], ids[2], ids[3]);
  }
}
