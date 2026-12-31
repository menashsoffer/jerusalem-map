import { CircleGeometry, CylinderGeometry, Matrix4, Shape, ShapeGeometry, Vector2, type BufferGeometry } from "three";
import type { SignKind } from "../data/streetData";
import { Model, type Look } from "./parts";

const STEEL: Look = { colour: "#6d7274", shine: 0.45 };
const CASE: Look = { colour: "#1d1f21", shine: 0.35 };
const DARK_LENS: Look = { colour: "#33373a", shine: 0.8 };
const LENS_RADIUS_M = 0.15; // 30 cm across on every road, p. 341 of the guide.
/** Lowest edge of a head: 2.5 m on a post, 5.5 m over the lanes. Traffic light guide, June 2025, p. 3-3, found by Gemini. */
export const GREEN_AT_M = { post: 2.7, arm: 5.7, walk: 2.62 };
export const LENS_STEP_M = { post: 0.33, arm: 0.33, walk: 0.25 };

const disc = (radius: number, x: number, y: number, z: number, thick = 0.03): [CylinderGeometry, Matrix4] =>
  [new CylinderGeometry(radius, radius, thick, 16).rotateZ(Math.PI / 2), new Matrix4().makeTranslation(x, y, z)];

/** Three round lenses with a hood over each, in a dark case. `low` is the height of the green one. */
function head(model: Model, low: number, z = 0): Model {
  model.box(-0.12, low - 0.2, z, 0.2, 1.06, 0.38, CASE).box(-0.13, low - 0.3, z, 0.02, 1.26, 0.58, CASE);
  for (const up of [0, 0.33, 0.66]) {
    model.add(disc(LENS_RADIUS_M - 0.005, 0, 0, 0)[0], DARK_LENS, new Matrix4().makeTranslation(-0.02, low + up, z));
    model.box(0.07, low + up + 0.145, z, 0.2, 0.015, 0.26, CASE).box(0.04, low + up, z - 0.15, 0.14, 0.14, 0.012, CASE).box(0.04, low + up, z + 0.15, 0.14, 0.14, 0.012, CASE);
  }
  return model;
}

export const signalModels = () => ({
  post: head(new Model().pole(-0.25, 0, 0, 3.7, 0.075, 0.065, STEEL), GREEN_AT_M.post).build(),
  /** The arm reaches over the lanes, which lie to the left of the driver's right-hand pavement. */
  arm: head(head(new Model().pole(-0.25, 0, 0, 6.5, 0.13, 0.09, STEEL).box(-0.25, 6.38, 2.1, 0.11, 0.11, 4.4, STEEL), GREEN_AT_M.post), GREEN_AT_M.arm, 4).build(),
  walk: new Model().pole(-0.2, 0, 0, 3.1, 0.055, 0.05, STEEL).box(-0.09, 2.5, 0, 0.16, 0.5, 0.26, CASE).add(...lensAt(GREEN_AT_M.walk)).add(...lensAt(GREEN_AT_M.walk + LENS_STEP_M.walk))
    .box(-0.12, 1.0, 0, 0.1, 0.2, 0.12, { colour: "#e0b52a", shine: 0.4 }).build(),
  /** One lit lens facing the front. */
  lens: new Model().add(disc(LENS_RADIUS_M, 0, 0, 0)[0], { colour: "#ffffff", tint: 1, glow: 4 }).build(),
});
export type SignalModels = ReturnType<typeof signalModels>;

function lensAt(height: number): [BufferGeometry, Look, Matrix4] {
  const [geometry, at] = disc(0.095, -0.015, height, 0);
  return [geometry, DARK_LENS, at];
}

/** A flat figure on the face of a sign: metres to the right and up from its middle, a hair in front of the layer below. */
const figure = (points: readonly (readonly [number, number])[], layer: number): BufferGeometry =>
  new ShapeGeometry(new Shape(points.map(([right, up]) => new Vector2(right, up)))).rotateY(Math.PI / 2).translate(0.02 + layer * 0.004, SIGN_MIDDLE_M, 0);
const round = (radius: number, layer: number, right = 0, up = 0): BufferGeometry =>
  new CircleGeometry(radius, 24).translate(right, up, 0).rotateY(Math.PI / 2).translate(0.02 + layer * 0.004, SIGN_MIDDLE_M, 0);
const SIGN_MIDDLE_M = 2.5;
const triangle = (half: number, isUp: boolean): [number, number][] => {
  const tall = half * 1.732, low = -tall / 3;
  return isUp ? [[-half, low], [half, low], [0, low + tall]] : [[half, -low], [-half, -low], [0, -low - tall]];
};
const square = (half: number): [number, number][] => [[-half, -half], [half, -half], [half, half], [-half, half]];

/** Give way, pedestrian crossing and no entry. The front (x) looks at the driver. */
export const signModels = (): Record<SignKind, BufferGeometry> => {
  const paint = (colour: string): Look => ({ colour, shine: 0.35 });
  const red = paint("#b3221c"), white = paint("#eeeeea"), blue = paint("#17539c"), black = paint("#151515");
  const post = (): Model => new Model().pole(-0.03, 0, 0, SIGN_MIDDLE_M + 0.32, 0.03, 0.03, STEEL, 6);
  return {
    301: post().add(figure(triangle(0.42, false), 0), red).add(figure(triangle(0.29, false), 1), white).build(),
    306: post().add(figure(square(0.3), 0), blue).add(figure(triangle(0.26, true), 1), white)
      .add(round(0.03, 2, 0.0, 0.11), black).add(figure([[-0.03, -0.02], [0.04, -0.02], [0.03, 0.07], [-0.03, 0.07]], 2), black)
      .add(figure([[-0.12, -0.13], [-0.08, -0.13], [0.03, -0.02], [-0.02, -0.02]], 2), black).add(figure([[0.06, -0.13], [0.1, -0.13], [0.04, -0.02], [0.0, -0.02]], 2), black).build(),
    402: post().add(round(0.3, 0), red).add(figure([[-0.21, -0.05], [0.21, -0.05], [0.21, 0.05], [-0.21, 0.05]], 1), white).build(),
  };
};
