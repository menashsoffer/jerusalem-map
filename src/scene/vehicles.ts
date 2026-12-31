import { CylinderGeometry, IcosahedronGeometry, Matrix4, type BufferGeometry } from "three";
import type { CabinShape } from "./cabinShapes";
import { carBody, FRONT_LIGHT, GLASS, PAINT, PLATE, REAR_LIGHT, RUBBER, TRIM, wheelPair, type CarShape } from "./carBody";
import { Model, type Look } from "./parts";

export type VehicleKind = "mini" | "hatch" | "sedan" | "suv" | "family" | "pickup" | "van" | "truck" | "scooter" | "taxi" | "bus";

/** Sizes of the most common models of each body type in Israel. Sources in docs/vehicles.md. No makers' marks are drawn. */
const SHAPES = {
  mini: { length: 3.595, width: 1.595, height: 1.485, wheelbase: 2.4, front: 0.66, wheel: 0.29, nose: 0.84, cowl: 0.98, waist: 1.0, tail: 0.98, glass: [0.82, 1.42, 3.2, 3.52], pillars: [2.0, 2.75], sideEnd: 3.1 },
  hatch: { length: 4.065, width: 1.775, height: 1.45, wheelbase: 2.58, front: 0.83, wheel: 0.31, nose: 0.82, cowl: 0.95, waist: 0.98, tail: 0.96, glass: [1.02, 1.72, 3.45, 3.95], pillars: [2.3, 3.1], sideEnd: 3.45 },
  sedan: { length: 4.63, width: 1.78, height: 1.435, wheelbase: 2.7, front: 0.93, wheel: 0.32, nose: 0.76, cowl: 0.93, waist: 1.0, tail: 1.0, glass: [1.16, 1.98, 3.3, 4.02], pillars: [2.5, 3.3], sideEnd: 3.62 },
  suv: { length: 4.515, width: 1.865, height: 1.645, wheelbase: 2.68, front: 0.92, wheel: 0.355, nose: 0.98, cowl: 1.1, waist: 1.14, tail: 1.12, glass: [1.12, 1.78, 3.85, 4.38], pillars: [2.42, 3.28], sideEnd: 3.95 },
  family: { length: 4.403, width: 1.848, height: 1.86, wheelbase: 2.785, front: 0.89, wheel: 0.33, nose: 1.0, cowl: 1.18, waist: 1.16, tail: 1.2, glass: [0.86, 1.6, 4.14, 4.33], pillars: [2.28, 3.3], sideEnd: 4.1 },
} satisfies Record<string, CarShape>;

/** Length in metres, for keeping distance on the road. */
export const LENGTHS: Record<VehicleKind, number> = { mini: 3.6, hatch: 4.1, sedan: 4.6, suv: 4.5, family: 4.4, pickup: 5.3, van: 5.3, truck: 7, scooter: 2.2, taxi: 4.6, bus: 12.1 };

/**
 * Share of each kind among moving and parked vehicles. Instinct counted the body types and colours in a sample of
 * 640,000 records of the Ministry of Transport's open register (31.12.2026). More buses and taxis than in the register: this is a city centre.
 */
export const MOVING: Record<VehicleKind, number> = { mini: 12, hatch: 25, sedan: 20, suv: 25, family: 2, pickup: 1, van: 4, truck: 2, scooter: 4, taxi: 5, bus: 5 };
export const PARKED: Record<VehicleKind, number> = { mini: 14, hatch: 29, sedan: 23, suv: 29, family: 2.5, pickup: 1, van: 3, truck: 0, scooter: 0, taxi: 0, bus: 0 };

/** Colours of all private and light commercial vehicles in the register: white 41.1, silver 17, grey 16.2, black 12.5, blue 5.1, red 1.8, other 6.3. */
export const COLOURS: readonly (readonly [colour: string, share: number])[] = [
  ["#f1f1ee", 41.1], ["#b9bdc1", 17], ["#8d9297", 8.1], ["#555a60", 8.1], ["#1a1b1e", 12.5], ["#29456f", 3.4], ["#3d5f8c", 1.7], ["#8c2520", 1.8], ["#b8a98c", 2.6], ["#6f5d49", 2], ["#4b5b4a", 0.7], ["#b5622a", 1],
];
/** These carry their own colours. */
export const PLAIN_WHITE: ReadonlySet<VehicleKind> = new Set<VehicleKind>(["taxi", "bus", "truck"]);

export function pickByShare<T>(options: readonly (readonly [T, number])[], luck: number): T {
  let left = luck * options.reduce((sum, [, share]) => sum + share, 0);
  for (const [option, share] of options) if ((left -= share) < 0) return option;
  return options[options.length - 1][0];
}
export const kindsOf = (shares: Record<VehicleKind, number>): (readonly [VehicleKind, number])[] => (Object.keys(shares) as VehicleKind[]).map((kind) => [kind, shares[kind]] as const);

const WHITE: Look = { colour: "#eeeeea", shine: 0.6 };

function van(): Model {
  const model = new Model()
    .profile([[-2.65, 0.34], [2.5, 0.3], [2.65, 0.55], [2.6, 0.95], [2.42, 1.1], [1.72, 1.3], [0.95, 2.18], [0.6, 2.3], [-2.58, 2.3], [-2.65, 2.2]], 1.94, 0.1, PAINT)
    .profile([[1.72, 1.29], [1.02, 2.12], [0.97, 2.12], [0.97, 1.29]], 1.76, 0.02, GLASS, 0)
    .box(1.12, 1.3, 0, 0.62, 0.5, 1.965, GLASS).box(2.58, 0.38, 0, 0.12, 0.26, 1.5, TRIM).box(2.66, 0.45, 0, 0.03, 0.11, 0.52, PLATE).box(-2.66, 0.6, 0, 0.03, 0.11, 0.52, PLATE)
    .box(-2.66, 1.35, 0.44, 0.03, 0.6, 0.62, GLASS).box(-2.66, 1.35, -0.44, 0.03, 0.6, 0.62, GLASS).box(0, 0.62, 0, 3.6, 0.1, 1.965, TRIM);
  for (const side of [-1, 1]) {
    model.box(2.52, 0.78, side * 0.72, 0.16, 0.18, 0.34, FRONT_LIGHT).box(-2.64, 0.95, side * 0.88, 0.05, 0.5, 0.12, REAR_LIGHT).box(1.5, 1.35, side * 1.08, 0.12, 0.3, 0.2, TRIM).box(0.55, 0.5, side * 0.97, 0.012, 1.6, 0.02, TRIM);
  }
  return wheelPair(wheelPair(model, 1.65, 0.97, 0.35), -1.65, 0.97, 0.35);
}

function truck(): Model {
  const model = new Model()
    .profile([[1.75, 0.5], [3.45, 0.45], [3.5, 1.3], [3.3, 2.3], [1.75, 2.35]], 2.15, 0.09, WHITE).profile([[3.52, 1.35], [3.34, 2.15], [3.2, 2.15], [3.2, 1.35]], 1.95, 0.02, GLASS)
    .box(2.75, 1.35, 0, 0.85, 0.75, 2.17, GLASS).box(-0.95, 0.95, 0, 5.1, 2.1, 2.25, { colour: "#dcdedd", shine: 0.35 }).box(-0.95, 0.75, 0, 5.1, 0.2, 2.0, TRIM)
    .box(3.5, 0.55, 0, 0.05, 0.11, 0.52, PLATE).box(-3.5, 0.65, 0, 0.04, 0.11, 0.52, PLATE);
  for (const side of [-0.85, 0.85]) model.box(3.48, 0.75, side, 0.08, 0.16, 0.3, FRONT_LIGHT).box(-3.5, 0.8, side, 0.05, 0.14, 0.3, REAR_LIGHT);
  return wheelPair(wheelPair(model, 2.55, 1.05, 0.42, 0.26), -1.75, 1.05, 0.42, 0.4);
}

function pickup(): Model {
  const cab: CarShape = { length: 5.32, width: 1.855, height: 1.865, wheelbase: 3.085, front: 0.98, wheel: 0.385, nose: 1.05, cowl: 1.18, waist: 1.18, tail: 1.12, glass: [1.35, 2.0, 3.3, 3.42], pillars: [2.62], sideEnd: 3.28 };
  return carBody(cab).box(-1.8, 1.13, 0, 1.45, 0.045, 1.42, TRIM);
}

/** A delivery scooter with its rider. */
function scooter(): Model {
  const rider: Look = { colour: "#2a3140", shine: 0.05 }, model = new Model();
  for (const x of [0.75, -0.72]) model.add(new CylinderGeometry(0.25, 0.25, 0.13, 14).rotateX(Math.PI / 2), RUBBER, new Matrix4().makeTranslation(x, 0.25, 0));
  model.box(0.1, 0.27, 0, 0.75, 0.09, 0.3, TRIM).box(-0.55, 0.42, 0, 0.75, 0.36, 0.3, PAINT).box(-0.4, 0.78, 0, 0.75, 0.08, 0.28, TRIM)
    .profile([[0.45, 0.3], [0.68, 0.35], [0.62, 1.0], [0.5, 1.05]], 0.36, 0.03, PAINT).box(0.56, 1.02, 0, 0.05, 0.05, 0.68, TRIM).box(0.68, 0.8, 0, 0.06, 0.13, 0.17, FRONT_LIGHT)
    .box(-0.94, 0.62, 0, 0.04, 0.09, 0.2, REAR_LIGHT).box(-0.97, 0.42, 0, 0.02, 0.13, 0.18, PLATE).box(-0.86, 0.88, 0, 0.42, 0.42, 0.42, { colour: "#23262b", shine: 0.25 })
    .box(-0.28, 0.86, 0, 0.26, 0.56, 0.42, rider).box(0.02, 0.8, 0.13, 0.5, 0.14, 0.15, rider).box(0.02, 0.8, -0.13, 0.5, 0.14, 0.15, rider)
    .box(0.24, 0.36, 0.13, 0.13, 0.5, 0.13, rider).box(0.24, 0.36, -0.13, 0.13, 0.5, 0.13, rider).box(0.12, 1.12, 0.26, 0.62, 0.1, 0.1, rider).box(0.12, 1.12, -0.26, 0.62, 0.1, 0.1, rider)
    .add(new IcosahedronGeometry(0.16, 1), { colour: "#e6e6e2", shine: 0.7 }, new Matrix4().makeTranslation(-0.2, 1.6, 0)).box(-0.08, 1.55, 0, 0.08, 0.1, 0.2, GLASS);
  return model;
}

/** A 12 m city bus with the wheel places of the design vehicle in the guide (2.6, 6.2 and 3.2 m). */
function bus(): Model {
  const green: Look = { colour: "#2f8a45", shine: 0.6 }, model = new Model()
    .profile([[-6, 0.34], [5.95, 0.34], [6.05, 0.6], [6.04, 1.15], [-6.02, 1.15]], 2.55, 0.07, green)
    .profile([[-6.0, 1.12], [6.03, 1.12], [5.88, 2.46], [-5.98, 2.46]], 2.5, 0.05, GLASS)
    .profile([[-6.0, 2.4], [5.9, 2.4], [5.72, 2.95], [5.5, 3.02], [-5.9, 3.02], [-6.0, 2.9]], 2.55, 0.09, WHITE)
    .box(-1.2, 3.0, 0, 4.8, 0.2, 1.8, { colour: "#d4d5d2", shine: 0.3 }).box(3.4, 3.0, 0, 1.5, 0.16, 1.5, { colour: "#d4d5d2", shine: 0.3 })
    .box(5.83, 2.5, 0, 0.12, 0.3, 1.75, { colour: "#f08a1c", glow: 0.6 }).box(6.06, 0.45, 0, 0.03, 0.12, 0.52, PLATE).box(-6.03, 0.62, 0, 0.03, 0.12, 0.52, PLATE)
    .box(-6.0, 1.3, 0, 0.08, 1.0, 2.2, WHITE);
  for (const x of [-4.6, -3.1, -1.6, -0.1, 2.9, 4.6]) model.box(x, 1.12, 0, 0.09, 1.32, 2.53, TRIM);
  for (const x of [5.15, 1.2, -4.0]) model.box(x, 0.38, 1.27, 1.15, 2.02, 0.03, GLASS).box(x, 0.38, 1.28, 0.05, 2.02, 0.03, TRIM);
  for (const side of [-1, 1]) {
    model.box(6.0, 0.66, side * 0.95, 0.12, 0.2, 0.4, FRONT_LIGHT).box(-6.02, 0.8, side * 1.1, 0.05, 0.6, 0.16, REAR_LIGHT).box(6.2, 1.95, side * 1.35, 0.13, 0.45, 0.2, TRIM).box(6.0, 2.42, side * 1.3, 0.4, 0.05, 0.05, TRIM);
  }
  return wheelPair(wheelPair(model, 6.0 - 2.6, 1.27, 0.48, 0.3), 6.0 - 8.8, 1.27, 0.48, 0.45);
}

/** The middle of each door on the right side of the bus. */
const BUS_DOORS = [5.15, 1.2, -4.0], BUS_DOOR_M = 1.15, BUS_SILL_M = 1.12, BUS_TOP_M = 2.42;
/** What lies between the doors, from the back to the front. */
const BETWEEN = [[-5.95, -4.0 - BUS_DOOR_M / 2], [-4.0 + BUS_DOOR_M / 2, 1.2 - BUS_DOOR_M / 2], [1.2 + BUS_DOOR_M / 2, 5.15 - BUS_DOOR_M / 2]] as const;
const LEFT_SEATS = [-5.2, -4.4, -3.6, -2.8, -2, -1.2, -0.4, 0.4, 1.6, 2.6, 3.5], RIGHT_SEATS = [-5.3, -2.9, -2.1, -1.3, -0.3, 2.3, 3.1, 3.9];
export const BUS_CABIN: CabinShape = {
  floor: 0.38,
  doors: BUS_DOORS.map((x) => ({ x, z: 1.27, y: 0.38, wide: BUS_DOOR_M, high: 2.02 })),
  panes: [
    { x: -0.05, y: BUS_SILL_M, z: -1.245, long: 11.8, high: BUS_TOP_M - BUS_SILL_M, wide: 0.02 }, { x: 5.93, y: BUS_SILL_M, z: 0, long: 0.03, high: BUS_TOP_M - BUS_SILL_M, wide: 2.46 },
    ...BETWEEN.map(([from, to]) => ({ x: (from + to) / 2, y: BUS_SILL_M, z: 1.245, long: to - from, high: BUS_TOP_M - BUS_SILL_M, wide: 0.02 })),
  ],
  // The first one drives.
  seats: [
    { x: 5.0, z: -0.65, isStanding: false, turn: 0 }, ...LEFT_SEATS.map((x) => ({ x, z: -0.92, isStanding: false, turn: 0 })), ...LEFT_SEATS.filter((_, i) => i % 2 === 0).map((x) => ({ x, z: -0.45, isStanding: false, turn: 0 })),
    ...RIGHT_SEATS.map((x) => ({ x, z: 0.88, isStanding: false, turn: 0 })), ...[-1.6, -0.2, 2.8, -3].map((x, i) => ({ x, z: 0.1, isStanding: true, turn: 1.2 + i * 1.9 })),
  ],
};

/** The same bus for close by: its windows and doors are open, and glass, doors and people are drawn by `cabins.ts`. */
export function openBusModel(): BufferGeometry {
  const green: Look = { colour: "#2f8a45", shine: 0.6 }, floor: Look = { colour: "#4a4e52", shine: 0.2, glow: 0.35 }, seat: Look = { colour: "#2d5a78", shine: 0.1, glow: 0.35 }, panel: Look = { colour: "#838c90", shine: 0.2, glow: 0.2 };
  const model = new Model()
    .profile([[5.72, 0.34], [5.95, 0.34], [6.05, 0.6], [6.04, 1.15], [5.72, 1.15]], 2.55, 0.05, green)
    .box(-0.12, 0.34, -0.56, 11.7, BUS_SILL_M - 0.34, 1.42, green).box(-0.12, 0.3, 0.56, 11.7, 0.08, 1.36, floor)
    .profile([[-6.0, 2.4], [5.9, 2.4], [5.72, 2.95], [5.5, 3.02], [-5.9, 3.02], [-6.0, 2.9]], 2.55, 0.09, WHITE)
    .box(-1.2, 3.0, 0, 4.8, 0.2, 1.8, { colour: "#d4d5d2", shine: 0.3 }).box(3.4, 3.0, 0, 1.5, 0.16, 1.5, { colour: "#d4d5d2", shine: 0.3 })
    .box(5.83, 2.5, 0, 0.12, 0.3, 1.75, { colour: "#f08a1c", glow: 0.6 }).box(6.06, 0.45, 0, 0.03, 0.12, 0.52, PLATE).box(-6.03, 0.62, 0, 0.03, 0.12, 0.52, PLATE)
    .box(-5.98, 0.34, 0, 0.1, 2.1, 2.5, WHITE).box(-6.02, 0.4, 0, 0.05, 0.75, 2.5, green)
    .box(-0.1, BUS_SILL_M, -0.55, 11.6, 0.012, 1.34, floor).box(-0.1, 2.37, 0, 11.4, 0.03, 0.9, { colour: "#dcdedc", glow: 0.9 });
  for (const [from, to] of BETWEEN) {
    model.box((from + to) / 2, 0.34, 0.71, to - from, BUS_SILL_M - 0.34, 1.13, green).box((from + to) / 2, BUS_SILL_M, 0.68, to - from, 0.012, 1.1, floor);
    for (const x of [from + 0.03, to - 0.03]) model.box(x, BUS_SILL_M, 1.245, 0.06, 1.3, 0.05, TRIM);
  }
  // What one sees through an open door: the walls beside it, the far side, and a pole.
  for (const x of BUS_DOORS) {
    for (const side of [-1, 1]) model.box(x + side * (BUS_DOOR_M / 2 - 0.01), 0.38, 0.7, 0.024, BUS_SILL_M - 0.38, 1.06, panel);
    model.box(x, 0.38, 0.16, BUS_DOOR_M, BUS_SILL_M - 0.38, 0.02, panel).pole(x, 0.38, 0.75, 2, 0.022, 0.022, { colour: "#d9a51e", shine: 0.5, glow: 0.3 }, 5);
  }
  for (const x of [-4.6, -3.1, -1.6, -0.1, 2.9, 4.6]) model.box(x, BUS_SILL_M, -1.245, 0.09, 1.3, 0.05, TRIM);
  for (const x of [-1.6, 3.2]) model.box(x, BUS_SILL_M, 1.245, 0.09, 1.3, 0.05, TRIM);
  for (const side of [-1, 1]) {
    model.box(5.93, BUS_SILL_M, side * 1.22, 0.1, 1.3, 0.09, TRIM).box(6.0, 0.66, side * 0.95, 0.12, 0.2, 0.4, FRONT_LIGHT).box(-6.03, 0.8, side * 1.1, 0.05, 0.6, 0.16, REAR_LIGHT)
      .box(6.2, 1.95, side * 1.35, 0.13, 0.45, 0.2, TRIM).box(6.0, 2.42, side * 1.3, 0.4, 0.05, 0.05, TRIM);
  }
  for (const { x, z, isStanding } of BUS_CABIN.seats) if (!isStanding) model.box(x - 0.24, BUS_SILL_M, z, 0.07, 0.3, 0.42, seat);
  return wheelPair(wheelPair(model, 6.0 - 2.6, 1.27, 0.48, 0.3), 6.0 - 8.8, 1.27, 0.48, 0.45).build();
}

export const vehicleModels = (): Record<VehicleKind, BufferGeometry> => ({
  mini: carBody(SHAPES.mini).build(), hatch: carBody(SHAPES.hatch).build(), sedan: carBody(SHAPES.sedan).build(), suv: carBody(SHAPES.suv).build(), family: carBody(SHAPES.family).build(),
  pickup: pickup().build(), van: van().build(), truck: truck().build(), scooter: scooter().build(), bus: bus().build(),
  // White, with a yellow sign on the roof: the Ministry of Transport's rule for taxis.
  taxi: carBody(SHAPES.sedan).box(-0.2, 1.42, 0, 0.2, 0.15, 0.62, { colour: "#f0c21c", shine: 0.4, glow: 1.4 }).build(),
});

/** A few boxes: enough from 100 m away. */
export const farCarModel = (): BufferGeometry => new Model()
  .box(0, 0.25, 0, 4.2, 0.72, 1.74, PAINT).profile([[1.0, 0.95], [0.35, 1.42], [-1.2, 1.44], [-1.85, 0.97]], 1.5, 0, GLASS).box(-0.42, 1.43, 0, 1.6, 0.03, 1.42, PAINT).build();
