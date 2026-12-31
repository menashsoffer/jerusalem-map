import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, type BufferGeometry } from "three";
import { BAY_M } from "./facadePaint";
import { Model, type Look } from "./parts";

export type WallModel = "bars" | "parapet" | "pale" | "glass" | "slats" | "closed" | "plants" | "laundry" | "cooler" | "bars-window" | "sill" | "hood" | "lamp" | "awning" | "striped";
/** `simple` stands in from afar. */
export interface WallShape { full: BufferGeometry; simple?: BufferGeometry }

export const AWNING_M = BAY_M;
const STONE: Look = { colour: "#d9ccb0", shine: 0.08 };
const DARK: Look = { colour: "#232529", shine: 0.3 };
const PALE: Look = { colour: "#d9d8d2", shine: 0.4 };
const GLASS: Look = { colour: "#4b5d66", shine: 0.93 };
const CLOTH: Look = { colour: "#ffffff", tint: 1, shine: 0.08 };
const LEAF_GREENS = ["#4d6b37", "#5f7d42", "#45602f"];

const slab = (): Model => new Model().box(0.6, -0.17, 0, 1.22, 0.18, 2.6, STONE);

/** Three sides of upright bars under a rail. */
function railed(look: Look, step: number, thick: number): Model {
  const model = slab().box(1.13, 0.98, 0, 0.05, 0.05, 2.45, look);
  for (let bar = -1.2; bar <= 1.21; bar += step) model.box(1.13, 0, bar, 0.022, 1, thick, look);
  for (const side of [-1.2, 1.2]) {
    model.box(0.57, 0.98, side, 1.12, 0.05, 0.05, look);
    for (let x = 0.2; x < 1.1; x += step * 1.3) model.box(x, 0, side, thick, 1, 0.022, look);
  }
  return model;
}
const railedFar = (look: Look, tall = 0.1): BufferGeometry => slab().box(1.13, 1 - tall, 0, 0.05, tall, 2.45, look).build();

const at = (x: number, y: number, z: number): Matrix4 => new Matrix4().makeTranslation(x, y, z);

function plants(): BufferGeometry {
  const model = new Model();
  for (const [z, size, tone] of [[-0.55, 0.2, 0], [-0.2, 0.26, 1], [0.18, 0.19, 2], [0.52, 0.24, 0]] as const) {
    model.box(0, 0, z, 0.24, 0.24, 0.26, { colour: "#a5603c" });
    model.add(new IcosahedronGeometry(size, 0), { colour: LEAF_GREENS[tone] }, at(0, 0.36, z)).add(new IcosahedronGeometry(size * 0.7, 0), { colour: LEAF_GREENS[(tone + 1) % 3] }, at(0.12, 0.2, z + 0.1));
  }
  return model.build();
}

/** The front (x) points away from the wall, and 0 is the floor of the storey, except where a comment says otherwise. */
export const wallModels = (): Record<WallModel, WallShape> => ({
  bars: { full: railed(DARK, 0.15, 0.022).build(), simple: railedFar(DARK) },
  pale: { full: railed(PALE, 0.13, 0.022).build(), simple: railedFar(PALE) },
  slats: { full: railed({ colour: "#7a5638", shine: 0.12 }, 0.17, 0.12).build(), simple: railedFar({ colour: "#7a5638" }, 0.95) },
  glass: {
    full: slab().box(1.13, 0.05, 0, 0.03, 0.95, 2.45, { colour: "#8fa9ad", shine: 0.95 }).box(1.13, 1, 0, 0.05, 0.05, 2.5, PALE)
      .box(0.57, 0.05, -1.22, 1.1, 0.95, 0.03, { colour: "#8fa9ad", shine: 0.95 }).box(0.57, 0.05, 1.22, 1.1, 0.95, 0.03, { colour: "#8fa9ad", shine: 0.95 }).build(),
    simple: slab().box(1.13, 0.05, 0, 0.03, 1, 2.45, { colour: "#8fa9ad", shine: 0.9 }).build(),
  },
  parapet: {
    full: new Model().box(0.6, -0.18, 0, 1.25, 0.2, 2.7, STONE).box(1.15, 0, 0, 0.14, 0.95, 2.7, { colour: "#e0d3b7" }).box(1.15, 0.95, 0, 0.2, 0.05, 2.76, { colour: "#e9dfc8" })
      .box(0.6, 0, -1.28, 1.2, 0.95, 0.14, { colour: "#d8caad" }).box(0.6, 0, 1.28, 1.2, 0.95, 0.14, { colour: "#d8caad" }).build(),
    simple: new Model().box(0.62, -0.18, 0, 1.24, 1.13, 2.7, { colour: "#d5c8ac" }).build(),
  },
  /** A balcony that was closed with aluminium windows and shutters. */
  closed: {
    full: new Model().box(0.6, -0.18, 0, 1.22, 0.2, 2.7, STONE).box(0.6, 0, 0, 1.2, 0.92, 2.66, { colour: "#d8ccb2" }).box(0.6, 0.92, 0, 1.16, 1.5, 2.6, GLASS)
      .box(0.6, 2.42, 0, 1.24, 0.14, 2.72, { colour: "#cfc7b4" }).box(1.17, 1.85, -0.65, 0.05, 0.57, 1.24, PALE)
      .box(1.18, 0.92, 0, 0.05, 1.5, 0.05, PALE).box(1.18, 0.92, -1.28, 0.05, 1.5, 0.05, PALE).box(1.18, 0.92, 1.28, 0.05, 1.5, 0.05, PALE).box(1.18, 0.9, 0, 0.06, 0.06, 2.62, PALE).box(1.18, 0.92, 0.64, 0.05, 1.5, 0.04, PALE).build(),
    simple: new Model().box(0.6, -0.18, 0, 1.22, 1.12, 2.7, { colour: "#d8ccb2" }).box(0.6, 0.94, 0, 1.18, 1.48, 2.62, GLASS).box(0.6, 2.42, 0, 1.24, 0.14, 2.72, { colour: "#cfc7b4" }).build(),
  },
  /** Stands inside the railing. */
  plants: { full: plants() },
  laundry: {
    full: new Model().box(0.28, 0.9, 0, 0.02, 0.02, 2.2, PALE).box(0.02, 0.9, 0, 0.02, 0.02, 2.2, PALE)
      .box(0.28, 0.32, -0.7, 0.02, 0.58, 0.5, CLOTH).box(0.28, 0.18, 0.05, 0.02, 0.72, 0.62, { colour: "#f1eee6" }).box(0.28, 0.45, 0.72, 0.02, 0.45, 0.36, CLOTH).build(),
  },
  cooler: {
    full: new Model().box(0.22, 0, 0, 0.3, 0.58, 0.84, { colour: "#dcdcd6", shine: 0.3 }).add(new CylinderGeometry(0.22, 0.22, 0.02, 10).rotateZ(Math.PI / 2), { colour: "#50555a" }, at(0.38, 0.29, 0.1))
      .box(0.18, -0.06, -0.3, 0.34, 0.05, 0.05, DARK).box(0.18, -0.06, 0.3, 0.34, 0.05, 0.05, DARK).box(0.05, -0.9, 0.36, 0.06, 0.95, 0.06, { colour: "#cfcabc" }).build(),
  },
  /** 0 is the foot of the window. */
  "bars-window": { full: windowBars() },
  sill: {
    full: new Model().box(0.17, -0.02, 0, 0.22, 0.18, 0.95, { colour: "#a5603c" }).add(new IcosahedronGeometry(0.2, 0), { colour: LEAF_GREENS[0] }, at(0.19, 0.24, -0.26)).add(new IcosahedronGeometry(0.22, 0), { colour: LEAF_GREENS[1] }, at(0.2, 0.22, 0.08))
      .add(new IcosahedronGeometry(0.18, 0), { colour: "#b8485a" }, at(0.2, 0.25, 0.34)).build(),
  },
  /** 0 is the head of the window. */
  hood: { full: new Model().add(new BoxGeometry(0.75, 0.04, 1.6), CLOTH, new Matrix4().makeRotationZ(-0.62).setPosition(0.3, 0, 0)).build() },
  lamp: { full: new Model().box(0.08, 0, 0, 0.16, 0.05, 0.1, DARK).box(0.14, -0.2, 0, 0.13, 0.22, 0.13, { colour: "#ffe2b0", shine: 0.5, glow: 2.2 }).build() },
  /** 0 is where the cloth meets the wall. */
  awning: { full: new Model().add(new BoxGeometry(1.35, 0.04, AWNING_M), CLOTH, new Matrix4().makeRotationZ(-0.36).setPosition(0.62, 0, 0)).box(1.24, -0.45, 0, 0.03, 0.24, AWNING_M, CLOTH).build() },
  striped: { full: stripedAwning() },
});

function windowBars(): BufferGeometry {
  const model = new Model();
  for (let bar = -0.6; bar <= 0.61; bar += 0.15) model.box(0.09, -0.04, bar, 0.018, 1.55, 0.018, DARK);
  for (const y of [0.02, 0.5, 0.98, 1.46]) model.box(0.09, y, 0, 0.02, 0.02, 1.26, DARK);
  for (const side of [-0.62, 0.62]) for (const y of [0.02, 1.46]) model.box(0.045, y, side, 0.09, 0.02, 0.02, DARK);
  return model.build();
}

function stripedAwning(): BufferGeometry {
  const model = new Model(), stripes = 10, wide = AWNING_M / stripes;
  for (let stripe = 0; stripe < stripes; stripe++) {
    const z = (stripe + 0.5) * wide - AWNING_M / 2, look = stripe % 2 ? CLOTH : { colour: "#eee9dc", shine: 0.08 };
    model.add(new BoxGeometry(1.35, 0.04, wide), look, new Matrix4().makeRotationZ(-0.36).setPosition(0.62, 0, z)).box(1.24, -0.45, z, 0.03, 0.24, wide, look);
  }
  return model.build();
}
