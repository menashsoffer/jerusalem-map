import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Matrix4 } from "three";
import { Model, type Look } from "./parts";

export const GLASS: Look = { colour: "#10171c", shine: 0.95 };
export const PAINT: Look = { colour: "#ffffff", tint: 1, shine: 0.72 };
export const RUBBER: Look = { colour: "#141416", shine: 0.1 };
export const TRIM: Look = { colour: "#1f2124", shine: 0.3 };
export const FRONT_LIGHT: Look = { colour: "#e9ecee", shine: 0.95, glow: 1.6 };
export const REAR_LIGHT: Look = { colour: "#9c1712", shine: 0.85, glow: 1.4 };
/** Israeli plates are yellow with black figures. No figures are drawn. */
export const PLATE: Look = { colour: "#f0b90f", shine: 0.3 };
const RIM: Look = { colour: "#a4a8ac", shine: 0.75 };

export interface CarShape {
  /** Published outer sizes in metres, see docs/vehicles.md. */
  length: number; width: number; height: number; wheelbase: number;
  /** From the front bumper to the front wheel. */
  front: number;
  wheel: number;
  /** Heights: tip of the bonnet, foot of the windscreen, waist at the back, tail. */
  nose: number; cowl: number; waist: number; tail: number;
  /** Metres from the front bumper: foot and top of the windscreen, top and foot of the rear window. */
  glass: readonly [number, number, number, number];
  /** Where paint comes between the side windows, metres from the front bumper. */
  pillars: readonly number[];
  /** Side glass ends here; what follows is metal up to the rear window. */
  sideEnd: number;
}

type Point = readonly [x: number, y: number, z: number];

/** A skin over rows of points; its normals are smooth inside one skin. */
function skin(rows: readonly (readonly Point[])[], isKept: (row: number, column: number) => boolean = () => true): BufferGeometry {
  const position = rows.flat(2), index: number[] = [], wide = rows[0].length;
  for (let row = 0; row + 1 < rows.length; row++) {
    for (let column = 0; column + 1 < wide; column++) {
      if (!isKept(row, column)) continue;
      const at = row * wide + column;
      index.push(at, at + 1, at + wide, at + wide, at + 1, at + wide + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const mix = (a: number, b: number, share: number): number => a + (b - a) * share;
/** Reads a curve given as pairs of place and value. */
function curve(points: readonly (readonly [number, number])[], at: number): number {
  const next = points.findIndex(([x]) => x >= at);
  if (next <= 0) return points[next < 0 ? points.length - 1 : 0][1];
  const [ax, ay] = points[next - 1], [bx, by] = points[next], share = (at - ax) / (bx - ax);
  return mix(ay, by, share * share * (3 - 2 * share));
}

export function wheelPair(model: Model, x: number, half: number, radius: number, wide = 0.21): Model {
  for (const side of [-1, 1]) {
    const turn = (z: number): Matrix4 => new Matrix4().makeRotationX(Math.PI / 2).setPosition(x, radius, z * side);
    model.add(new CylinderGeometry(radius + 0.055, radius + 0.055, 0.1, 18), RUBBER, turn(half - 0.035))
      .add(new CylinderGeometry(radius, radius, wide, 18), RUBBER, turn(half - wide / 2 + 0.025))
      .add(new CylinderGeometry(radius * 0.68, radius * 0.68, 0.02, 14), RIM, turn(half + 0.028))
      .add(new CylinderGeometry(radius * 0.2, radius * 0.2, 0.02, 8), TRIM, turn(half + 0.034));
    for (let spoke = 0; spoke < 5; spoke++) {
      model.add(new CylinderGeometry(radius * 0.085, radius * 0.13, radius * 0.42, 3).translate(0, radius * 0.42, 0).rotateZ((spoke / 5) * Math.PI * 2 + 0.3), TRIM, new Matrix4().makeTranslation(x, radius, (half + 0.034) * side));
    }
  }
  return model;
}

/** A passenger car as one smooth body with a glass house on it. The front points along x. */
export function carBody(shape: CarShape): Model {
  const { length, width, height, wheelbase, front, wheel, nose, cowl, waist, tail, glass: [foot, top, end, low], pillars, sideEnd } = shape;
  const half = width / 2, toX = (fromFront: number): number => length / 2 - fromFront;
  const deck: [number, number][] = [[0, nose - 0.2], [0.12, nose - 0.05], [0.4, nose + 0.03], [foot, cowl], [low, waist], [length - 0.18, tail + 0.02], [length - 0.05, tail - 0.06], [length, tail - 0.22]];
  const plan: [number, number][] = [[0, 0.7], [0.1, 0.84], [0.32, 0.95], [0.8, 1], [length - 0.9, 1], [length - 0.3, 0.95], [length - 0.08, 0.86], [length, 0.76]];
  const stations = [0, 0.05, 0.12, 0.22, 0.4, 0.7, foot * 0.8, foot, top, (top + end) / 2, end, low, ...(length - 0.4 > low + 0.05 ? [length - 0.4] : []), length - 0.18, length - 0.08, length - 0.03, length].sort((a, b) => a - b);
  const model = new Model();
  const ring = (at: number): Point[] => {
    const x = toX(at), wide = half * curve(plan, at), up = curve(deck, at), sill = at < 0.1 || at > length - 0.1 ? 0.36 : 0.24;
    const right: Point[] = [[x, sill, wide * 0.9], [x, sill + 0.1, wide * 0.985], [x, mix(sill, up, 0.52), wide], [x, mix(sill, up, 0.78), wide * 0.985], [x, up - 0.05, wide * 0.94], [x, up, wide * 0.84], [x, up + 0.025, wide * 0.4]];
    return [...right, ...[...right].reverse().map(([px, py, pz]): Point => [px, py, -pz])];
  };
  const rows = stations.map(ring), flat = (row: readonly Point[]): Point[] => row.map(([x, y]) => [x, mix(0.3, y, 0.98), 0]);
  // The lamps are part of the skin, so they follow its curve: columns 3 and 9 are the shoulders, 2 and 10 lie below them.
  const isFrontLamp = (row: number, column: number): boolean => stations[row] >= 0.04 && stations[row + 1] <= 0.41 && (column === 3 || column === 9);
  const isRearLamp = (row: number, column: number): boolean => stations[row] >= length - 0.19 && stations[row + 1] <= length - 0.02 && [2, 3, 9, 10].includes(column);
  model.add(skin(rows, isFrontLamp), FRONT_LIGHT).add(skin(rows, isRearLamp), REAR_LIGHT)
    .add(skin(rows, (row, column) => !isFrontLamp(row, column) && !isRearLamp(row, column)), PAINT).add(skin([flat(rows[0]), rows[0]]), PAINT).add(skin([rows[rows.length - 1], flat(rows[rows.length - 1])]), PAINT);

  // The glass house: a waist line, a line under the roof edge, the roof edge and the middle of the roof.
  const roof = height - 0.02, lean = half * 0.94, under = half * 0.76;
  const upper = (at: number): number => (at <= top ? mix(cowl, roof, (at - foot) / (top - foot)) : at >= end ? mix(roof, waist, (at - end) / (low - end)) : roof + 0.025 * Math.sin(((at - top) / (end - top)) * Math.PI));
  const cuts = [...new Set([foot, (foot + top) / 2, top, ...pillars.flatMap((pillar) => [pillar - 0.05, pillar + 0.05]), sideEnd, end, (end + low) / 2, low])].sort((a, b) => a - b);
  const houseRow = (at: number, side: number): Point[] => {
    const x = toX(at), base = curve(deck, at) - 0.03, up = Math.max(base + 0.01, upper(at)), rise = (up - base) / (roof - base), inner = mix(lean * 0.93, under, rise);
    return [[x, base, lean * 0.93 * side], [x, mix(base, up, 0.86), mix(lean * 0.93, inner, 0.9) * side], [x, up - 0.012 * rise, inner * 0.96 * side], [x, up + 0.012 * rise, inner * 0.5 * side], [x, up + 0.018 * rise, 0]];
  };
  const isPillar = (row: number): boolean => pillars.some((pillar) => Math.abs((cuts[row] + cuts[row + 1]) / 2 - pillar) < 0.045) || cuts[row] >= sideEnd - 0.01;
  const isScreen = (row: number): boolean => cuts[row + 1] <= top + 0.01 || cuts[row] >= end - 0.01;
  for (const side of [1, -1]) {
    const house = cuts.map((at) => houseRow(at, side)), ordered = side > 0 ? house : house.map((row) => [...row].reverse());
    const real = (column: number): number => (side > 0 ? column : 3 - column);
    const isGlass = (row: number, column: number): boolean => (real(column) === 0 ? !isPillar(row) : real(column) > 1 && isScreen(row));
    model.add(skin(ordered, isGlass), GLASS).add(skin(ordered, (row, column) => !isGlass(row, column)), PAINT);
  }

  const frontWheel = toX(front), rearWheel = frontWheel - wheelbase, face = length / 2, back = -length / 2;
  wheelPair(wheelPair(model, frontWheel, half, wheel), rearWheel, half, wheel);
  model.box(0, 0.17, 0, length - 1.1, 0.12, width - 0.16, TRIM)
    .box(face - 0.05, 0.3, 0, 0.09, 0.15, width * 0.56, TRIM).box(face - 0.035, nose - 0.24, 0, 0.09, 0.09, width * 0.4, TRIM)
    .box(face + 0.02, 0.43, 0, 0.02, 0.11, 0.52, PLATE).box(back - 0.015, tail - 0.36, 0, 0.03, 0.11, 0.52, PLATE).box(back + 0.02, 0.28, 0, 0.1, 0.14, width * 0.7, TRIM);
  for (const side of [-1, 1]) {
    model.box(toX(foot + 0.32), curve(deck, foot) - 0.02, side * (half + 0.07), 0.1, 0.13, 0.18, PAINT)
      .box(toX(foot + 0.35), 0.3, side * (half * 0.985), 0.012, waist - 0.42, 0.02, TRIM);
    for (const pillar of pillars) model.box(toX(pillar), 0.32, side * (half * 0.99), 0.012, waist - 0.42, 0.02, TRIM).box(toX(pillar - 0.22), waist - 0.17, side * half, 0.17, 0.028, 0.03, TRIM);
  }
  return model;
}
