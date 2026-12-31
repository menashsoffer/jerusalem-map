import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from "three";

/** What a face is made of. The first three carry a painted stone texture, tinted by the colour of the face. */
/** "room" glows at night: open shops and lamps. "sheet" lets light through, "tiles" are the red roof tiles of ordinary houses, "tilework" is painted ceramic, "house" is sawn stone that no lamp lights at night, "far" is a whole landmark seen from far away. */
export type Skin = "ashlar" | "rough" | "rampart" | "trim" | "metal" | "glass" | "lit" | "room" | "sheet" | "tiles" | "tilework" | "gold" | "house" | "far";
export type Rgb = readonly [number, number, number];
/** A place on the plan of a landmark: metres along its front, and metres out from it. */
export type Spot = readonly [along: number, out: number];
/** A rectangle on that plan. */
export type Block = readonly [alongFrom: number, alongTo: number, outFrom: number, outTo: number];
type Point = readonly [along: number, up: number, out: number];

export interface Opening {
  /** Middle of the opening, metres from the start of the wall. */
  at: number;
  sill: number;
  wide: number;
  tall: number;
  head?: "flat" | "round" | "pointed";
  /** How far the filling lies behind the wall. */
  deep?: number;
  /** "stone" is a blind niche, "room" an open shop. "none" leaves a hole to walk through. */
  fill?: "window" | "dark" | "wood" | "stone" | "room" | "none";
  /** Colour of the window bars, or null for none. */
  bars?: Rgb | null;
  hasSill?: boolean;
  /** Width of a raised band of stone around the opening. */
  surround?: number;
}

export interface Placing {
  /** The point on the plan (0, 0) and the level (up = 0) in the city. */
  x: number; y: number; z: number;
  /** Unit vector of "along" in x, z. "Out" lies a quarter turn from it, on the side that `side` says. */
  along: readonly [number, number];
  side: 1 | -1;
}

export const DARK_ROOM: Rgb = [0.035, 0.032, 0.03];
/** Rise of a pointed arch for each metre of half its width. */
const POINTED = 1.28;
const STONE_WHITE: Rgb = [0.86, 0.8, 0.68], DARK = DARK_ROOM, SHOP: Rgb = [0.16, 0.11, 0.065], WOOD: Rgb = [0.13, 0.085, 0.05];

class Pile {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly uv: number[] = [];
  readonly colour: number[] = [];
  readonly index: number[] = [];
}

/** Builds one landmark out of flat faces in its own coordinates and sorts them by material. */
export class Mason {
  private readonly piles = new Map<Skin, Pile>();

  /** `steps` is the number of straight pieces in half a circle. */
  constructor(private readonly placing: Placing, private readonly steps: number, private readonly random: () => number) {}

  toWorld(along: number, out: number): readonly [number, number] {
    const { x, z, along: [ax, az], side } = this.placing;
    return [x + along * ax - out * az * side, z + along * az + out * ax * side];
  }

  /** A flat face with any number of corners. `facing` tells its outer side; the order of the corners does not matter. */
  face(skin: Skin, tint: Rgb, corners: readonly Point[], facing: Point, triangles?: readonly (readonly number[])[], smooth?: readonly Point[]): void {
    const pile = this.piles.get(skin) ?? new Pile(), start = pile.position.length / 3, { y, along: [ax, az], side } = this.placing;
    this.piles.set(skin, pile);
    const turn = ([a, up, o]: Point): Point => [a * ax - o * az * side, up, a * az + o * ax * side];
    const flat = turn(facing), length = Math.hypot(...facing) || 1, isTiles = skin === "tiles", isFloor = !isTiles && Math.abs(facing[1]) / length > 0.75, wide = Math.hypot(facing[0], facing[2]) || 1;
    corners.forEach((corner, i) => {
      const [x, z] = this.toWorld(corner[0], corner[2]), normal = smooth ? turn(smooth[i]) : flat, size = Math.hypot(...normal) || 1;
      pile.position.push(x, y + corner[1], z);
      pile.normal.push(normal[0] / size, normal[1] / size, normal[2] / size);
      if (isFloor) pile.uv.push(corner[0], corner[2]);
      else pile.uv.push((corner[0] * facing[2] - corner[2] * facing[0]) / wide, isTiles ? (corner[1] * length) / wide : corner[1]);
      pile.colour.push(...tint);
    });
    for (const [a, b, c] of triangles ?? corners.slice(2).map((_, i) => [0, i + 1, i + 2])) {
      const p = [a, b, c].map((i) => corners[i].slice() as number[]), u = [0, 1, 2].map((k) => p[1][k] - p[0][k]), v = [0, 1, 2].map((k) => p[2][k] - p[0][k]);
      // In plan coordinates (along, up, out) the turn of the corners depends on which side is out.
      const dot = ((u[1] * v[2] - u[2] * v[1]) * facing[0] + (u[2] * v[0] - u[0] * v[2]) * facing[1] + (u[0] * v[1] - u[1] * v[0]) * facing[2]) * side;
      if (dot >= 0) pile.index.push(start + a, start + b, start + c);
      else pile.index.push(start + a, start + c, start + b);
    }
  }

  /** The line around an opening, from its lower left corner over the top, in wall coordinates. */
  private outline({ at, sill, wide, tall, head = "flat" }: Opening, grow = 0): [number, number][] {
    const half = wide / 2 + grow, top = sill + tall + grow, points: [number, number][] = [[at - half, sill]];
    if (head === "flat") points.push([at - half, top], [at + half, top]);
    else {
      const count = Math.max(4, Math.round(this.steps / (wide > 2.5 ? 1 : 2)) * 2), rise = head === "round" ? half : half * POINTED;
      // A pointed arch is two arcs whose centres lie past the middle, on the far side of each.
      const shift = (rise * rise - half * half) / (2 * half);
      for (let i = 0; i <= count; i++) {
        const across = -Math.cos((Math.PI * i) / count) * half;
        points.push([at + across, top - rise + Math.sqrt(Math.max(0, (half + shift) ** 2 - (Math.abs(across) + shift) ** 2))]);
      }
    }
    points.push([at + half, sill]);
    return points;
  }

  /**
   * An upright wall from one spot to another. `outer` is any spot in front of it. `top` may bend: metres along and up, left to right.
   * Openings are real holes with sides, so that light and shadow fall into them.
   */
  wall(skin: Skin, tint: Rgb, from: Spot, to: Spot, outer: Spot, bottom: number, top: number | readonly (readonly [number, number])[], openings: readonly Opening[] = [], trim: Rgb = STONE_WHITE): void {
    const da = to[0] - from[0], db = to[1] - from[1], length = Math.hypot(da, db);
    if (length < 0.02) return;
    const [ua, ub] = [da / length, db / length], sign = (outer[0] - from[0]) * -ub + (outer[1] - from[1]) * ua >= 0 ? 1 : -1, na = -ub * sign, nb = ua * sign;
    const place = (along: number, up: number, out = 0): Point => [from[0] + ua * along + na * out, up, from[1] + ub * along + nb * out];
    const facing: Point = [na, 0, nb];
    const edge = typeof top === "number" ? [[0, top], [length, top]] as const : top;
    const contour = [[0, bottom], ...edge, [length, bottom]].map(([a, b]) => new Vector2(a, b));
    const holes = openings.map((opening) => this.outline(opening).map(([a, b]) => new Vector2(a, b)));
    // The triangulation may turn the lists around, so the corners are read after it.
    const triangles = ShapeUtils.triangulateShape(contour, holes);
    this.face(skin, tint, [contour, ...holes].flat().map(({ x, y }) => place(x, y)), facing, triangles);
    for (const opening of openings) this.fill(opening, place, facing, [ua, ub], trim, skin, tint);
  }

  private fill(opening: Opening, place: (along: number, up: number, out?: number) => Point, facing: Point, [ua, ub]: Spot, trim: Rgb, skin: Skin, tint: Rgb): void {
    const { at, sill, wide, tall, head = "flat", deep = 0.26, fill = "window", bars = null, hasSill = fill === "window", surround = 0 } = opening, line = this.outline(opening);
    for (let i = 0; i < line.length; i++) {
      const [a, b] = [line[i], line[(i + 1) % line.length]], inward = [b[1] - a[1], a[0] - b[0]];
      const middle = [(a[0] + b[0]) / 2 - at, (a[1] + b[1]) / 2 - sill - tall / 2];
      const turn = inward[0] * middle[0] + inward[1] * middle[1] > 0 ? -1 : 1;
      this.face("trim", trim, [place(...a), place(...b), place(b[0], b[1], -deep), place(a[0], a[1], -deep)], [ua * inward[0] * turn, inward[1] * turn, ub * inward[0] * turn]);
    }
    const isLit = fill === "window" && this.random() < 0.42;
    const back = line.map(([a, b]) => place(a, b, -deep));
    if (fill === "window") this.face(isLit ? "lit" : "glass", [1, 1, 1], back, facing);
    else if (fill === "stone") this.face(skin, tint, back, facing);
    else if (fill === "room") this.face("room", SHOP, back, facing);
    else if (fill !== "none") this.face("metal", fill === "wood" ? WOOD : DARK, back, facing);
    if (bars) {
      const near = -deep + 0.03, thin = 0.05, bar = (left: number, right: number, low: number, high: number): void =>
        this.face("metal", bars, [place(left, low, near), place(right, low, near), place(right, high, near), place(left, high, near)], facing);
      const top = sill + tall - (head === "flat" ? 0 : 0.05);
      bar(at - thin / 2, at + thin / 2, sill, top);
      for (const share of tall > 1.7 ? [0.34, 0.68] : [0.5]) bar(at - wide / 2, at + wide / 2, sill + tall * share - thin / 2, sill + tall * share + thin / 2);
      bar(at - wide / 2, at + wide / 2, sill, sill + thin * 1.4);
      if (head === "flat") { bar(at - wide / 2, at - wide / 2 + thin, sill, top); bar(at + wide / 2 - thin, at + wide / 2, sill, top); }
    }
    if (hasSill) this.slab(place, facing, [ua, ub], at - wide / 2 - 0.12, at + wide / 2 + 0.12, sill - 0.14, sill, 0.12, trim);
    if (surround > 0) {
      const outer = this.outline(opening, surround), out = 0.07;
      for (let i = 0; i + 1 < line.length; i++) {
        this.face("trim", trim, [place(...line[i], out), place(...line[i + 1], out), place(...outer[i + 1], out), place(...outer[i], out)], facing);
        const [a, b] = [outer[i], outer[i + 1]], away = [a[1] - b[1], b[0] - a[0]], turn = away[0] * (a[0] - at) + away[1] * (a[1] - sill - tall / 2) >= 0 ? 1 : -1;
        this.face("trim", trim, [place(...a), place(...b), place(...b, out), place(...a, out)], [ua * away[0] * turn, away[1] * turn, ub * away[0] * turn]);
      }
    }
  }

  /** A stone bar on the face of a wall. */
  private slab(place: (along: number, up: number, out?: number) => Point, facing: Point, [ua, ub]: Spot, left: number, right: number, low: number, high: number, out: number, tint: Rgb): void {
    this.face("trim", tint, [place(left, low, out), place(right, low, out), place(right, high, out), place(left, high, out)], facing);
    this.face("trim", tint, [place(left, high), place(right, high), place(right, high, out), place(left, high, out)], [0, 1, 0]);
    this.face("trim", tint, [place(left, low), place(right, low), place(right, low, out), place(left, low, out)], [0, -1, 0]);
    for (const [end, sign] of [[left, -1], [right, 1]]) this.face("trim", tint, [place(end, low), place(end, low, out), place(end, high, out), place(end, high)], [ua * sign, 0, ub * sign]);
  }

  /** A level floor or roof over any outline. */
  floor(skin: Skin, tint: Rgb, ring: readonly Spot[], level: number, facesUp = true): void {
    const contour = ring.map(([a, b]) => new Vector2(a, b)), triangles = ShapeUtils.triangulateShape(contour, []);
    this.face(skin, tint, contour.map(({ x, y }): Point => [x, level, y]), [0, facesUp ? 1 : -1, 0], triangles);
  }

  /** Walls around an outline, with a roof. */
  prism(skin: Skin, tint: Rgb, ring: readonly Spot[], bottom: number, top: number, roof: { skin: Skin; tint: Rgb } | null = { skin, tint }): void {
    const isLeft = areaOf(ring) > 0;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      this.wall(skin, tint, a, b, outside(a, b, isLeft), bottom, top);
    });
    if (roof) this.floor(roof.skin, roof.tint, ring, top);
  }

  box(skin: Skin, tint: Rgb, a0: number, a1: number, b0: number, b1: number, bottom: number, top: number): void {
    this.prism(skin, tint, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]], bottom, top);
    this.floor(skin, tint, [[a0, b0], [a1, b0], [a1, b1], [a0, b1]], bottom, false);
  }

  /** Runs a moulding along the walls of an outline. `profile` lists metres out and up, from below to above. */
  moulding(skin: Skin, tint: Rgb, line: readonly Spot[], isClosed: boolean, outsideIsLeft: boolean, profile: readonly (readonly [number, number])[]): void {
    const count = line.length, sign = outsideIsLeft ? 1 : -1;
    const away = (i: number): Spot => {
      const [a, b] = [line[i % count], line[(i + 1) % count]], length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(-(b[1] - a[1]) / length) * sign, ((b[0] - a[0]) / length) * sign];
    };
    const corner = line.map((_, i): Spot => {
      const after = away(isClosed ? i : Math.min(i, count - 2)), before = away(isClosed ? (i + count - 1) % count : Math.max(i - 1, 0));
      const sum: Spot = [after[0] + before[0], after[1] + before[1]], stretch = 2 / Math.max(0.3, sum[0] ** 2 + sum[1] ** 2);
      return [sum[0] * stretch, sum[1] * stretch];
    });
    for (let i = 0; i < (isClosed ? count : count - 1); i++) {
      const next = (i + 1) % count, facing = away(i);
      for (let step = 0; step + 1 < profile.length; step++) {
        const [low, high] = [profile[step], profile[step + 1]], at = (end: number, [out, up]: readonly [number, number]): Point => [line[end][0] + corner[end][0] * out, up, line[end][1] + corner[end][1] * out];
        const rise = high[1] - low[1], lean = low[0] - high[0], size = Math.hypot(rise, lean) || 1;
        this.face(skin, tint, [at(i, low), at(next, low), at(next, high), at(i, high)], [facing[0] * (rise / size), lean / size, facing[1] * (rise / size)]);
      }
    }
  }

  /** A round or many-sided body around an upright axis. `profile` lists radius and height from below to above. */
  turned(skin: Skin, tint: Rgb, middle: Spot, profile: readonly (readonly [number, number])[], sides: number, isSmooth = true, turn = 0): void {
    const ring = (i: number): Spot => [Math.cos((i / sides) * Math.PI * 2 + turn), Math.sin((i / sides) * Math.PI * 2 + turn)];
    for (let step = 0; step + 1 < profile.length; step++) {
      const [[r0, y0], [r1, y1]] = [profile[step], profile[step + 1]], lean = (r0 - r1) / (Math.hypot(r0 - r1, y1 - y0) || 1), out = (y1 - y0) / (Math.hypot(r0 - r1, y1 - y0) || 1);
      for (let i = 0; i < sides; i++) {
        const [a, b, m] = [ring(i), ring(i + 1), ring(i + 0.5)], at = ([x, y]: Spot, r: number, up: number): Point => [middle[0] + x * r, up, middle[1] + y * r];
        const corners = r1 < 0.001 ? [at(a, r0, y0), at(b, r0, y0), at(a, 0, y1)] : [at(a, r0, y0), at(b, r0, y0), at(b, r1, y1), at(a, r1, y1)];
        const lit = ([x, y]: Spot): Point => [x * out, lean, y * out];
        this.face(skin, tint, corners, lit(m), undefined, isSmooth ? (r1 < 0.001 ? [lit(a), lit(b), lit(m)] : [lit(a), lit(b), lit(b), lit(a)]) : undefined);
      }
    }
  }

  dome(skin: Skin, tint: Rgb, middle: Spot, base: number, radius: number, tall: number): void {
    const rows = Math.max(4, this.steps), normalRows = Array.from({ length: rows + 1 }, (_, i): [number, number] => {
      const angle = (i / rows) * Math.PI * 0.5;
      return [Math.cos(angle) * radius, base + Math.sin(angle) * tall];
    });
    normalRows[rows][0] = 0;
    this.turned(skin, tint, middle, normalRows, this.steps * 3);
  }

  /** The upper side of a barrel vault between two spots, `half` wide to each side, or the side that one sees from below. */
  vault(skin: Skin, tint: Rgb, from: Spot, to: Spot, half: number, spring: number, rise: number, isUnder = false): void {
    const face = isUnder ? -1 : 1, length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1, side: Spot = [-(to[1] - from[1]) / length, (to[0] - from[0]) / length], count = this.steps;
    const radius = (half * half + rise * rise) / (2 * rise), reach = Math.asin(Math.min(1, half / radius));
    const bow = (i: number): { across: number; up: number; lit: Point } => {
      const angle = -reach + (i / count) * reach * 2;
      return { across: Math.sin(angle) * radius, up: spring + rise - radius * (1 - Math.cos(angle)), lit: [side[0] * Math.sin(angle) * face, Math.cos(angle) * face, side[1] * Math.sin(angle) * face] };
    };
    for (let i = 0; i < count; i++) {
      const [a, b] = [bow(i), bow(i + 1)], at = (end: Spot, { across, up }: { across: number; up: number }): Point => [end[0] + side[0] * across, up, end[1] + side[1] * across];
      this.face(skin, tint, [at(from, a), at(to, a), at(to, b), at(from, b)], bow(i + 0.5).lit, undefined, [a.lit, a.lit, b.lit, b.lit]);
    }
  }

  build(): ReadonlyMap<Skin, BufferGeometry> {
    const built = new Map<Skin, BufferGeometry>();
    for (const [skin, { position, normal, uv, colour, index }] of this.piles) {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
      geometry.setAttribute("normal", new Float32BufferAttribute(normal, 3));
      geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
      geometry.setAttribute("color", new Float32BufferAttribute(colour, 3));
      geometry.setIndex(index);
      geometry.computeBoundingSphere();
      built.set(skin, geometry);
    }
    return built;
  }
}

/** Twice the signed area: above 0 when the outline turns from "along" towards "out". */
export function areaOf(ring: readonly Spot[]): number {
  return ring.reduce((sum, [a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length];
    return sum + a * d - c * b;
  }, 0);
}

/** A spot just outside the edge from a to b of an outline whose area is positive (`isLeft`) or negative. */
export function outside(a: Spot, b: Spot, isLeft: boolean): Spot {
  const sign = isLeft ? 1 : -1;
  return [(a[0] + b[0]) / 2 + (b[1] - a[1]) * sign, (a[1] + b[1]) / 2 - (b[0] - a[0]) * sign];
}

/** The rounded top of a gable wall, for `Mason.wall`: flat shoulders and one low arch between them. */
export function archedTop(length: number, eaves: number, middle: number, half: number, rise: number, steps: number): [number, number][] {
  const radius = (half * half + rise * rise) / (2 * rise), reach = Math.asin(Math.min(1, half / radius));
  const bow = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const angle = -reach + (i / steps) * reach * 2;
    return [middle + Math.sin(angle) * radius, eaves + rise - radius * (1 - Math.cos(angle)) + 0.001];
  });
  return [[0, eaves], ...bow, [length, eaves]];
}
