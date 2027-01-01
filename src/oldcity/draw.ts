import type { Mason, Opening, Skin, Spot } from "../landmarks/mason";
import type { Shape } from "./shapeList";

/** Where a list of shapes stands: the point (0, 0), its level, and the unit vector of "along" in x, z. "Out" lies a quarter turn to the right of it. */
export interface Stand { x: number; y: number; z: number; along: readonly [number, number] }

export const HERE: Stand = { x: 0, y: 0, z: 0, along: [1, 0] };

/** Draws a list of shapes with a mason. `skinOf` may swap a material. */
export function drawShapes(mason: Mason, shapes: readonly Shape[], { x, y, z, along: [ax, az] }: Stand = HERE, skinOf: (shape: Shape) => Skin = ({ skin }) => skin): void {
  const at = ([along, out]: Spot): Spot => [x + ax * along - az * out, z + az * along + ax * out];
  const line = (profile: readonly (readonly [number, number])[]): [number, number][] => profile.map(([first, up]) => [first, up + y]);
  for (const shape of shapes) {
    const skin = skinOf(shape), { tint } = shape;
    switch (shape.kind) {
      case "wall": {
        const openings = shape.openings?.map((opening): Opening => ({ ...opening, sill: opening.sill + y }));
        mason.wall(skin, tint, at(shape.from), at(shape.to), at(shape.outer), shape.bottom + y, typeof shape.top === "number" ? shape.top + y : line(shape.top), openings);
        break;
      }
      case "prism": {
        const ring = shape.ring.map(at);
        mason.prism(skin, tint, ring, shape.bottom + y, shape.top + y);
        if (shape.under) mason.floor(skin, tint, ring, shape.bottom + y, false);
        break;
      }
      case "box": {
        const [[a0, a1], [b0, b1]] = [shape.along, shape.out];
        const ring = ([[a0, b0], [a1, b0], [a1, b1], [a0, b1]] as const).map(at);
        mason.prism(skin, tint, ring, shape.bottom + y, shape.top + y);
        if (shape.under) mason.floor(skin, tint, ring, shape.bottom + y, false);
        break;
      }
      case "turned": mason.turned(skin, tint, at(shape.middle), line(shape.profile), shape.sides, shape.sides > 5, (shape.turn ?? 0) + Math.atan2(az, ax)); break;
      case "vault": {
        // Both sides, because people walk under it.
        mason.vault(skin, tint, at(shape.from), at(shape.to), shape.half, shape.spring + y, shape.rise);
        mason.vault(skin, tint, at(shape.from), at(shape.to), shape.half, shape.spring + y - 0.02, shape.rise, true);
        break;
      }
      case "face": mason.face(skin, tint, shape.corners.map(([along, up, out]) => { const [cx, cz] = at([along, out]); return [cx, up + y, cz] as const; }), [ax * shape.facing[0] - az * shape.facing[2], shape.facing[1], az * shape.facing[0] + ax * shape.facing[2]]); break;
    }
  }
}
