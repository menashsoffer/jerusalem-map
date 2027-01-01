import { IcosahedronGeometry, Matrix4, type BufferGeometry } from "three";
import { Model, type Look } from "./parts";
import { PEOPLE, type PersonKind } from "./people";

const TRIM: Look = { colour: "#232529", shine: 0.3 };
const STEEL: Look = { colour: "#4b5052", shine: 0.45 };
const STONE: Look = { colour: "#d9ccb0", shine: 0.08 };

const BULB: Look = { colour: "#ffe2b0", shine: 0.6, glow: 3 };

export const streetModels = () => ({
  /** The arm reaches towards the road, which is the front. */
  lamp: new Model().pole(0, 0, 0, 7.6, 0.11, 0.06, STEEL).box(0.8, 7.5, 0, 1.7, 0.07, 0.07, STEEL).box(1.75, 7.42, 0, 0.75, 0.12, 0.3, STEEL).box(1.75, 7.38, 0, 0.6, 0.04, 0.24, BULB).pole(0, 0, 0, 0.5, 0.17, 0.15, STEEL).build(),
  lantern: new Model().pole(0, 0, 0, 3.7, 0.09, 0.055, TRIM).pole(0, 0, 0, 0.45, 0.17, 0.12, TRIM).pole(0, 3.7, 0, 0.45, 0.13, 0.2, BULB, 6).pole(0, 4.15, 0, 0.22, 0.27, 0.03, TRIM, 6).build(),
  shelter: new Model()
    .box(-0.5, 2.3, 0, 1.5, 0.1, 4, { colour: "#5c6063", shine: 0.5 }).box(-1.15, 0.3, 0, 0.03, 1.9, 3.8, { colour: "#9fb4b9", shine: 0.95 })
    .box(-0.9, 0.42, 0, 0.42, 0.07, 2.6, { colour: "#8b6b46" }).box(-0.9, 0, -0.9, 0.08, 0.45, 0.08, STEEL).box(-0.9, 0, 0.9, 0.08, 0.45, 0.08, STEEL)
    .pole(-1.15, 0, -1.9, 2.3, 0.05, 0.05, STEEL).pole(-1.15, 0, 1.9, 2.3, 0.05, 0.05, STEEL)
    .box(-0.5, 0.5, 1.95, 1.2, 1.6, 0.12, { colour: "#e9eef0", shine: 0.6, glow: 0.8 })
    .pole(0.35, 0, -2.6, 2.7, 0.04, 0.04, STEEL).box(0.35, 2.1, -2.6, 0.06, 0.75, 0.55, { colour: "#f2c521", shine: 0.4 }).build(),
  bench: new Model().box(0, 0.42, 0, 0.48, 0.06, 1.8, { colour: "#8a6640" }).box(-0.25, 0.55, 0, 0.06, 0.4, 1.8, { colour: "#8a6640" }).box(0, 0, -0.7, 0.45, 0.42, 0.08, STEEL).box(0, 0, 0.7, 0.45, 0.42, 0.08, STEEL).build(),
  bin: new Model().pole(0, 0, 0, 0.85, 0.24, 0.27, { colour: "#4d5b4b" }, 10).pole(0, 0.85, 0, 0.12, 0.3, 0.2, TRIM, 10).build(),
  recycling: new Model().box(0, 0, 0, 1.3, 1.6, 1.8, { colour: "#e07b28", shine: 0.35 }).box(0, 1.6, 0, 1.0, 0.18, 1.5, { colour: "#c2661c", shine: 0.35 }).box(0.66, 1.1, 0, 0.03, 0.22, 0.6, TRIM).build(),
  tap: new Model().box(0, 0, 0, 0.4, 0.95, 0.4, STONE).box(0.25, 0.7, 0, 0.18, 0.07, 0.07, STEEL).build(),
  bollard: new Model().pole(0, 0, 0, 0.85, 0.09, 0.08, TRIM, 8).build(),
  /** Its arm reaches over both tracks and holds the wires, see WIRE_M in tram.ts. */
  mast: new Model().pole(0, 0, 0, 6.7, 0.13, 0.1, STEEL).box(3.4, 6.05, 0, 6.8, 0.07, 0.07, STEEL).box(1.4, 6.35, 0, 2.8, 0.03, 0.03, STEEL).box(2.6, 5.76, 0, 0.04, 0.3, 0.04, STEEL).box(6.6, 5.76, 0, 0.04, 0.3, 0.04, STEEL).build(),
  /** A roof on two posts, glass behind the bench and a lit sign, as on the platforms of the light rail. The front faces the track. */
  platformShelter: new Model()
    .box(-0.2, 2.6, 0, 1.9, 0.12, 5.2, { colour: "#e6e8e8", shine: 0.5 }).box(-0.85, 0.35, 0, 0.04, 2.1, 4.8, { colour: "#9fb4b9", shine: 0.95 }).pole(-0.85, 0, -2.3, 2.6, 0.07, 0.07, STEEL).pole(-0.85, 0, 2.3, 2.6, 0.07, 0.07, STEEL)
    .box(-0.55, 0.44, -0.6, 0.42, 0.06, 2.6, { colour: "#8b6b46" }).box(-0.55, 0, -1.6, 0.08, 0.44, 0.08, STEEL).box(-0.55, 0, 0.4, 0.08, 0.44, 0.08, STEEL).box(-0.7, 0.5, 1.6, 0.16, 1.7, 1.1, { colour: "#e9eef0", shine: 0.6, glow: 0.8 })
    .box(0.2, 2.3, 0, 0.06, 0.28, 1.5, { colour: "#20262b", shine: 0.7 }).build(),
});

/** Everyone who walks in the street. */
export type Figure = "trousers" | "dress" | PersonKind;

export function personModel(kind: Figure): BufferGeometry {
  if (kind !== "trousers" && kind !== "dress") return figureModel(kind);
  const skin: Look = { colour: "#b98a68" }, clothes: Look = { colour: "#ffffff", tint: 1, shine: 0.05 }, dark: Look = { colour: "#2b2f3a" };
  const model = new Model();
  const isDress = kind === "dress", step = isDress ? 0.18 : 0.42;
  for (const [z, swing] of [[-0.1, step], [0.1, -step]] as const) {
    model.pole(0, 0.05, z, isDress ? 0.55 : 0.85, 0.065, 0.09, { ...(isDress ? skin : dark), swing }, 6).box(0.05, 0, z, 0.26, 0.08, 0.1, { ...dark, swing });
  }
  if (isDress) model.pole(0, 0.38, 0, 0.62, 0.27, 0.17, clothes, 8);
  model.pole(0, 0.9, 0, 0.55, 0.16, 0.2, clothes, 8).pole(0, 1.42, 0, 0.1, 0.17, 0.07, clothes, 8)
    .add(new IcosahedronGeometry(0.115, 1), skin, new Matrix4().makeScale(1, 1.18, 0.95).setPosition(0.01, 1.62, 0))
    .add(new IcosahedronGeometry(0.122, 1), { colour: isDress ? "#4a3222" : "#231a14" }, new Matrix4().makeScale(1, 0.9, 1).setPosition(-0.025, 1.68, 0));
  for (const z of [-0.24, 0.24]) model.pole(0, 0.85, z, 0.55, 0.045, 0.055, clothes, 5);
  return model.build();
}

function figureModel(kind: PersonKind): BufferGeometry {
  const model = new Model();
  for (const part of PEOPLE[kind].parts) {
    const { x, y, z, colour, tint, swing, hip } = part, look: Look = { colour, tint: tint ? 1 : 0, shine: 0.05, swing, hip };
    if (part.shape === "box") model.box(x, y, z, part.wide, part.high, part.deep, look);
    else if (part.shape === "pole") model.pole(x, y, z, part.high, part.below, part.above, look, part.sides);
    else model.add(new IcosahedronGeometry(part.radius, 1), look, new Matrix4().makeScale(1, part.squash, 1).setPosition(x, y, z));
  }
  return model.build();
}
