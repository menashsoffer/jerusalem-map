import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Matrix4, Shape, Vector2,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { weld } from "./weld";

/**
 * Small objects are built from simple parts and merged, so each kind costs one draw call.
 * Every vertex carries a "look": how much of the instance colour it takes, how shiny it is,
 * how much it glows at night, and how many metres it swings (legs).
 */
export interface Look { colour: string; tint?: number; shine?: number; glow?: number; /** Metres for each metre below the hip, to the front or, below 0, to the back. */ swing?: number; /** Nothing above this height swings. */ hip?: number }

export class Model {
  private readonly parts: BufferGeometry[] = [];

  add(geometry: BufferGeometry, { colour, tint = 0, shine = 0.15, glow = 0, swing = 0, hip = 0.85 }: Look, at: Matrix4 | null = null): this {
    const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (at) part.applyMatrix4(at);
    const count = part.getAttribute("position").count, { r, g, b } = new Color(colour);
    const height = part.getAttribute("position");
    const colours = new Float32Array(count * 3), looks = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      colours.set([r, g, b], i * 3);
      looks.set([tint, shine, glow, swing === 0 ? 0 : swing * Math.max(0, hip - height.getY(i))], i * 4);
    }
    part.setAttribute("color", new BufferAttribute(colours, 3));
    part.setAttribute("look", new BufferAttribute(looks, 4));
    part.deleteAttribute("uv");
    this.parts.push(part);
    return this;
  }

  /** A box given by its middle on the ground plane, its lowest point and its size. x is forward. */
  box(x: number, y: number, z: number, length: number, height: number, width: number, look: Look): this {
    return this.add(new BoxGeometry(length, height, width), look, new Matrix4().makeTranslation(x, y + height / 2, z));
  }

  pole(x: number, y: number, z: number, height: number, bottom: number, top: number, look: Look, sides = 7): this {
    return this.add(new CylinderGeometry(top, bottom, height, sides, 1), look, new Matrix4().makeTranslation(x, y + height / 2, z));
  }

  /** A side view (x forward, y up) given a width across, with softened edges. */
  profile(points: readonly (readonly [number, number])[], width: number, bevel: number, look: Look, z = 0): this {
    const outline = new Shape(points.map(([x, y]) => new Vector2(x, y)));
    const geometry = new ExtrudeGeometry(outline, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 1 });
    return this.add(geometry, look, new Matrix4().makeTranslation(0, 0, z - width / 2 + bevel));
  }

  /** Takes over the parts of another model, moved as a whole. */
  join(other: Model, move: Matrix4): this {
    this.parts.push(...other.parts.map((part) => part.clone().applyMatrix4(move)));
    return this;
  }

  build(): BufferGeometry {
    const merged = mergeGeometries(this.parts);
    if (!merged) throw new Error("The parts of a model do not fit together");
    // Triangles that meet share their corners, so the graphics card works out each corner once.
    const names = ["position", "normal", "color", "look"], { sheets, index } = weld(Object.fromEntries(names.map((name) => {
      const { array, itemSize } = merged.getAttribute(name);
      return [name, { array: array as Float32Array, size: itemSize }];
    })));
    const geometry = new BufferGeometry();
    for (const name of names) geometry.setAttribute(name, new BufferAttribute(sheets[name].array, sheets[name].size));
    geometry.setIndex(new BufferAttribute(index, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }
}
