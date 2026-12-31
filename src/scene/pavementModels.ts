import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, TorusGeometry, type BufferGeometry } from "three";
import { randomFrom } from "../data/random";
import { Model, type Look } from "./parts";

export type PavementModel = "table" | "parasol" | "bistro" | "fruit" | "flowers" | "bookcart" | "rail" | "stand" | "board" | "planter" | "planterbox" | "bench" | "bin" | "cabinet" | "bicycle" | "bollard";
export interface PavementShape { full: BufferGeometry; simple?: BufferGeometry; reachM: number }

const WOOD: Look = { colour: "#8a6640", shine: 0.12 }, CRATE: Look = { colour: "#a8824f" }, STEEL: Look = { colour: "#6d7376", shine: 0.45 }, DARK: Look = { colour: "#26282b", shine: 0.3 };
const STONE: Look = { colour: "#cbbd9f" }, CLAY: Look = { colour: "#a5603c" }, CLOTH: Look = { colour: "#ffffff", tint: 1, shine: 0.06 };
const GREENS = ["#4d6b37", "#5f7d42", "#45602f"];

const at = (x: number, y: number, z: number): Matrix4 => new Matrix4().makeTranslation(x, y, z);
const ball = (model: Model, x: number, y: number, z: number, size: number, colour: string, detail = 0): Model => model.add(new IcosahedronGeometry(size, detail), { colour }, at(x, y, z));

/** A chair that looks along x, away from its back. `turn` moves it around the middle. */
function chair(model: Model, away: number, turn: number, seat: Look): void {
  const part = new Model().box(away, 0.43, 0, 0.4, 0.035, 0.4, seat).box(away + 0.19, 0.46, 0, 0.03, 0.42, 0.38, seat);
  for (const x of [-0.17, 0.17]) for (const z of [-0.17, 0.17]) part.box(away + x, 0, z, 0.025, 0.43, 0.025, DARK);
  model.join(part, new Matrix4().makeRotationY(turn));
}

function table(chairs: number): Model {
  const model = new Model().add(new CylinderGeometry(0.36, 0.36, 0.03, 14), { colour: "#e4dccb", shine: 0.4 }, at(0, 0.73, 0)).pole(0, 0, 0, 0.72, 0.03, 0.03, DARK, 6).pole(0, 0, 0, 0.03, 0.22, 0.2, DARK, 10);
  model.pole(0.1, 0.75, 0.08, 0.08, 0.035, 0.04, { colour: "#f3f0e8", shine: 0.5 }, 7).pole(-0.12, 0.75, -0.1, 0.16, 0.025, 0.02, { colour: "#6d4a2c", shine: 0.6 }, 6);
  for (let i = 0; i < chairs; i++) chair(model, 0.62, (i / chairs) * Math.PI * 2 + 0.3, i % 2 ? WOOD : { colour: "#7b5a3c", shine: 0.15 });
  return model;
}

function parasol(): BufferGeometry {
  return table(4).pole(0, 0.7, 0, 1.75, 0.025, 0.025, { colour: "#8b7250" }, 6).pole(0, 2.3, 0, 0.42, 1.32, 0.05, CLOTH, 8).pole(0, 2.18, 0, 0.12, 1.32, 1.32, CLOTH, 8).build();
}

/** Sloping crates full of fruit, on a wooden stand. */
function fruit(): BufferGeometry {
  const model = new Model(), random = randomFrom("fruit stall"), colours = ["#d8402f", "#f09a29", "#6fa03c", "#e7c93b", "#8b3f6a", "#c9562c", "#4f8a3a", "#e8e0cf"];
  for (const [step, x, y] of [[0, 0.16, 0.24], [1, -0.16, 0.6]] as const) {
    model.box(x, 0, 0, 0.3, y - 0.02, 1.7, { colour: "#7d5c36" });
    for (let column = 0; column < 4; column++) {
      const z = -0.64 + column * 0.425, colour = colours[column + step * 4];
      model.box(x, y, z, 0.32, 0.03, 0.4, CRATE).box(x + 0.15, y, z, 0.02, 0.14, 0.4, CRATE).box(x - 0.15, y, z, 0.02, 0.18, 0.4, CRATE).box(x, y, z - 0.195, 0.32, 0.14, 0.015, CRATE).box(x, y, z + 0.195, 0.32, 0.14, 0.015, CRATE);
      for (let i = 0; i < 9; i++) ball(model, x - 0.1 + (i % 3) * 0.1, y + 0.12 + random() * 0.04, z - 0.12 + Math.floor(i / 3) * 0.12, 0.062, colour);
    }
  }
  return model.build();
}
const fruitFar = (): BufferGeometry => new Model().box(0.16, 0, 0, 0.3, 0.38, 1.7, CRATE).box(-0.16, 0, 0, 0.3, 0.74, 1.7, CRATE)
  .box(0.16, 0.38, -0.42, 0.28, 0.05, 0.8, { colour: "#d8702f" }).box(0.16, 0.38, 0.42, 0.28, 0.05, 0.8, { colour: "#8fa03c" }).box(-0.16, 0.74, -0.42, 0.28, 0.05, 0.8, { colour: "#a8503a" }).box(-0.16, 0.74, 0.42, 0.28, 0.05, 0.8, { colour: "#5f8a3a" }).build();

function flowers(): BufferGeometry {
  const model = new Model(), colours = ["#d8485a", "#f0c23c", "#f3eef6", "#b45fb0", "#f08a4a", "#f4b8c8"];
  for (const [x, y] of [[0.18, 0], [-0.16, 0.35]] as const) for (let i = 0; i < 4; i++) {
    const z = -0.6 + i * 0.4, colour = colours[(i + (y > 0 ? 3 : 0)) % colours.length];
    if (y > 0) model.box(x, 0, z, 0.3, y, 0.38, CRATE);
    model.pole(x, y, z, 0.28, 0.1, 0.13, STEEL, 8);
    ball(model, x, y + 0.36, z, 0.15, GREENS[i % 3]);
    for (const [dx, dz] of [[0.08, 0], [-0.06, 0.08], [-0.04, -0.09], [0.02, 0.02]]) ball(model, x + dx, y + 0.5, z + dz, 0.075, colour);
  }
  return model.build();
}

function bookcart(): BufferGeometry {
  const model = new Model().box(0, 0.5, 0, 0.42, 0.04, 1.3, WOOD).box(0, 0.16, 0, 0.42, 0.04, 1.3, WOOD), random = randomFrom("book cart");
  for (const x of [-0.18, 0.18]) for (const z of [-0.62, 0.62]) model.box(x, 0, z, 0.04, 0.78, 0.04, WOOD);
  for (const y of [0.2, 0.54]) for (let z = -0.56; z < 0.56; z += 0.07) model.box(0.02, y, z, 0.3, 0.18 + random() * 0.08, 0.058, { colour: ["#7b2f2a", "#27485c", "#c9a24a", "#33513d", "#d8cfbd", "#44304f"][Math.floor(random() * 6)] });
  return model.build();
}

function clothesRail(): BufferGeometry {
  const model = new Model().box(0, 1.5, 0, 0.03, 0.03, 1.4, STEEL), random = randomFrom("rail");
  for (const z of [-0.68, 0.68]) model.box(0, 0, z, 0.03, 1.5, 0.03, STEEL).box(0, 0.03, z, 0.5, 0.03, 0.03, STEEL);
  for (let z = -0.58; z < 0.6; z += 0.085) model.box(0, 1.46 - 0.7 - random() * 0.25, z, 0.36, 0.7 + random() * 0.2, 0.05, random() < 0.3 ? CLOTH : { colour: ["#e8e2d6", "#2f3950", "#8c3b3d", "#c7a36b", "#5e7263", "#b9c4cf"][Math.floor(random() * 6)] });
  return model.build();
}

/** A turning stand with small goods. */
function stand(): BufferGeometry {
  const model = new Model().pole(0, 0, 0, 1.65, 0.025, 0.025, STEEL, 6).pole(0, 0, 0, 0.05, 0.26, 0.24, DARK, 10), random = randomFrom("stand");
  for (const y of [0.45, 0.8, 1.15, 1.45]) for (let i = 0; i < 6; i++) {
    const turn = (i / 6) * Math.PI * 2;
    model.box(Math.cos(turn) * 0.2, y, Math.sin(turn) * 0.2, 0.09, 0.2, 0.11, { colour: ["#c9a24a", "#2f6d9a", "#d8d4c8", "#a8453a", "#4d7a62"][Math.floor(random() * 5)], shine: 0.3 });
  }
  return model.build();
}

function bicycle(): BufferGeometry {
  const model = new Model(), frame: Look = { colour: "#ffffff", tint: 1, shine: 0.4 };
  const tube = (ax: number, ay: number, bx: number, by: number): void => {
    const long = Math.hypot(bx - ax, by - ay);
    model.add(new CylinderGeometry(0.016, 0.016, long, 5), frame, new Matrix4().makeRotationZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2).setPosition((ax + bx) / 2, (ay + by) / 2, 0));
  };
  for (const x of [-0.5, 0.5]) model.add(new TorusGeometry(0.32, 0.018, 4, 16), DARK, at(x, 0.34, 0));
  tube(-0.5, 0.34, -0.12, 0.34); tube(-0.12, 0.34, -0.2, 0.78); tube(-0.5, 0.34, -0.2, 0.74); tube(-0.2, 0.72, 0.36, 0.76); tube(-0.12, 0.34, 0.36, 0.72); tube(0.5, 0.34, 0.34, 0.92);
  return model.box(-0.22, 0.8, 0, 0.24, 0.05, 0.13, DARK).box(0.33, 0.93, 0, 0.04, 0.03, 0.5, DARK).build();
}

function planter(isBox: boolean): BufferGeometry {
  const model = isBox ? new Model().box(0, 0, 0, 0.6, 0.5, 1.4, STONE).box(0, 0.5, 0, 0.66, 0.05, 1.46, { colour: "#ddd1b6" }) : new Model().pole(0, 0, 0, 0.42, 0.17, 0.25, CLAY, 9);
  if (isBox) for (const [z, size, tone] of [[-0.48, 0.24, 0], [-0.14, 0.3, 1], [0.22, 0.26, 2], [0.52, 0.22, 1]] as const) ball(model, 0, 0.66, z, size, GREENS[tone], 1);
  else ball(ball(model, 0, 0.62, 0, 0.27, GREENS[0], 1), 0.06, 0.86, 0.04, 0.2, GREENS[1], 1);
  return model.build();
}

/** Things on the pavement. The front (x) looks away from the wall. */
export const pavementModels = (): Record<PavementModel, PavementShape> => ({
  table: { full: table(3).build(), simple: new Model().box(0, 0.7, 0, 0.66, 0.05, 0.66, { colour: "#e4dccb" }).box(0, 0, 0, 0.06, 0.7, 0.06, DARK).box(0.62, 0, 0.1, 0.36, 0.86, 0.36, WOOD).box(-0.45, 0, 0.42, 0.36, 0.86, 0.36, WOOD).build(), reachM: 190 },
  parasol: { full: parasol(), simple: new Model().pole(0, 2.18, 0, 0.5, 1.32, 0.05, CLOTH, 8).pole(0, 0, 0, 2.2, 0.03, 0.03, DARK, 4).box(0, 0.4, 0, 1.3, 0.35, 1.3, WOOD).build(), reachM: 260 },
  bistro: { full: new Model().join(table(0), new Matrix4().makeScale(0.72, 1, 0.72)).join(sideChairs(), new Matrix4()).build(), reachM: 90 },
  fruit: { full: fruit(), simple: fruitFar(), reachM: 220 },
  flowers: { full: flowers(), reachM: 130 },
  bookcart: { full: bookcart(), reachM: 90 },
  rail: { full: clothesRail(), reachM: 100 },
  stand: { full: stand(), reachM: 90 },
  board: { full: new Model().add(boxLeaning(1), { colour: "#6d4a2c" }).add(boxLeaning(-1), { colour: "#6d4a2c" }).add(boxLeaning(1, 0.02), { colour: "#22262a" }).add(boxLeaning(-1, 0.02), { colour: "#22262a" }).build(), reachM: 100 },
  planter: { full: planter(false), reachM: 130 },
  planterbox: { full: planter(true), reachM: 220 },
  bench: { full: new Model().box(0, 0.42, 0, 0.48, 0.06, 1.8, WOOD).box(-0.25, 0.55, 0, 0.06, 0.4, 1.8, WOOD).box(0, 0, -0.7, 0.45, 0.42, 0.08, STEEL).box(0, 0, 0.7, 0.45, 0.42, 0.08, STEEL).build(), reachM: 220 },
  bin: { full: new Model().pole(0, 0, 0, 0.85, 0.24, 0.27, { colour: "#4d5b4b" }, 10).pole(0, 0.85, 0, 0.12, 0.3, 0.2, DARK, 10).build(), reachM: 180 },
  cabinet: { full: new Model().box(0, 0.08, 0, 0.36, 1.05, 0.85, { colour: "#a9ab9f", shine: 0.25 }).box(0, 0, 0, 0.4, 0.09, 0.9, { colour: "#8d8a80" }).box(0, 1.13, 0, 0.42, 0.05, 0.92, { colour: "#96988c" }).box(0.185, 0.12, 0, 0.01, 0.96, 0.02, DARK).build(), reachM: 180 },
  bicycle: { full: bicycle(), reachM: 85 },
  bollard: { full: new Model().pole(0, 0, 0, 0.82, 0.075, 0.07, { colour: "#33373a", shine: 0.35 }, 8).pole(0, 0.82, 0, 0.06, 0.07, 0.03, { colour: "#33373a", shine: 0.35 }, 8).pole(0, 0.62, 0, 0.09, 0.077, 0.077, { colour: "#d9d6cc", shine: 0.4 }, 8).build(), reachM: 170 },
});

function sideChairs(): Model {
  const model = new Model();
  chair(model, 0.5, Math.PI / 2, WOOD);
  chair(model, 0.5, -Math.PI / 2, WOOD);
  return model;
}

function boxLeaning(side: 1 | -1, out = 0): BufferGeometry {
  const tall = out > 0 ? 0.8 : 0.95;
  return new BoxGeometry(0.02, tall, out > 0 ? 0.46 : 0.56).translate(0, tall / 2, 0).applyMatrix4(new Matrix4().makeRotationZ(side * 0.2).setPosition(side * (0.2 + out * 0.6), out > 0 ? 0.06 : 0, 0));
}
