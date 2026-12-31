import { IcosahedronGeometry, Matrix4, type BufferGeometry } from "three";
import { Model, type Look } from "./parts";

/** What opens in a vehicle and where people sit, in metres from its middle: x forward, y up, z to the right. */
export interface CabinShape {
  floor: number;
  /** Double doors. `z` also says which side they are on. */
  doors: readonly { x: number; y: number; z: number; wide: number; high: number }[];
  panes: readonly { x: number; y: number; z: number; long: number; high: number; wide: number }[];
  seats: readonly { x: number; z: number; isStanding: boolean; turn: number }[];
}

/** One leaf of a double door, 1 m wide and 1 m high, with its foot in the middle. */
export function doorLeafModel(): BufferGeometry {
  const frame: Look = { colour: "#151b20", shine: 0.88 }, seam: Look = { colour: "#5d6367", shine: 0.4 }, glass: Look = { colour: "#2b3a42", shine: 0.95 };
  return new Model().box(0, 0, 0, 1, 1, 0.04, frame).box(0, 0.1, 0, 0.74, 0.82, 0.05, glass).box(-0.48, 0, 0, 0.04, 1, 0.055, seam).box(0.48, 0, 0, 0.04, 1, 0.055, seam).build();
}

/** Head and shoulders: the rest is behind the wall. The foot is the floor of the vehicle, for someone who sits. */
export function passengerModel(): BufferGeometry {
  // The lamps inside light them at night.
  const skin: Look = { colour: "#b98a68", glow: 0.3 }, clothes: Look = { colour: "#ffffff", tint: 1, shine: 0.05, glow: 0.3 }, hair: Look = { colour: "#2a1e16", glow: 0.3 };
  return new Model().pole(0, 0.55, 0, 0.5, 0.17, 0.2, clothes, 6).pole(0, 1.05, 0, 0.1, 0.18, 0.07, clothes, 6)
    .add(new IcosahedronGeometry(0.115, 0), skin, new Matrix4().makeScale(1, 1.2, 0.95).setPosition(0.015, 1.25, 0))
    .add(new IcosahedronGeometry(0.125, 0), hair, new Matrix4().makeScale(1, 0.95, 1).setPosition(-0.03, 1.31, 0)).build();
}
export const STANDS_HIGHER_M = 0.38;
