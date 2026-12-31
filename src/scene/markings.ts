import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from "three";
import type { City, RoadPiece } from "../data/cityData";
import { randomFrom } from "../data/random";
import type { Spot, Stroke, Way } from "../data/streetData";
import type { Surroundings } from "./surroundings";
import { groundAt } from "./terrain";

type Rgb = readonly [number, number, number];
const WHITE: Rgb = [0.72, 0.72, 0.69];
const IRON: Rgb = [0.13, 0.13, 0.135];
const FRESH_TAR: Rgb = [0.085, 0.085, 0.09];
const LIFT_M = 0.078;
/** All sizes below are from the official guide; docs/road-rules.md gives the page of each. */
const STOP_LINE_M = 0.3;
const STRIPE_M = 0.5;
const KERB_GAP_M = 0.2;
const BAY_LINE_M = 0.1;
const BAY_DEEP_M = 5;

/** A place on a line: its position and its unit direction there. */
export interface Pose { x: number; z: number; dx: number; dz: number }

export function poseAt(line: Float32Array, distance: number): Pose {
  let left = Math.max(0, distance);
  for (let i = 0; i + 3 < line.length; i += 2) {
    const dx = line[i + 2] - line[i], dz = line[i + 3] - line[i + 1], length = Math.hypot(dx, dz);
    if (length === 0) continue;
    if (left <= length || i + 5 >= line.length) {
      const share = Math.min(1, left / length);
      return { x: line[i] + dx * share, z: line[i + 1] + dz * share, dx: dx / length, dz: dz / length };
    }
    left -= length;
  }
  return { x: line[0], z: line[1], dx: 1, dz: 0 };
}

const BLOCK_M = 420;
/** The block of the city that a place lies in. */
export const blockOf = (x: number, z: number): string => `${Math.floor(x / BLOCK_M)}/${Math.floor(z / BLOCK_M)}`;

class Painter {
  private readonly blocks = new Map<string, { position: number[]; colour: number[] }>();

  constructor(private readonly city: City) {}

  /** A painted rectangle: `along` metres in the direction of the pose, `wide` metres across, `side` metres to its right. */
  bar({ x, z, dx, dz }: Pose, along: number, wide: number, side: number, colour: Rgb): void {
    const point = (forward: number, across: number): [number, number] => [
      x + dx * forward - dz * (side + across), z + dz * forward + dx * (side + across),
    ];
    this.face([point(-along / 2, -wide / 2), point(along / 2, -wide / 2), point(along / 2, wide / 2), point(-along / 2, wide / 2)], colour);
  }

  /** A flat shape with its corners in order, given as metres forward and to the right. */
  shape({ x, z, dx, dz }: Pose, corners: readonly (readonly [number, number])[], colour: Rgb): void {
    this.face(corners.map(([forward, across]) => [x + dx * forward - dz * across, z + dz * forward + dx * across]), colour);
  }

  private face(corners: readonly (readonly [number, number])[], colour: Rgb): void {
    const key = blockOf(corners[0][0], corners[0][1]), block = this.blocks.get(key) ?? { position: [], colour: [] };
    this.blocks.set(key, block);
    for (let i = 2; i < corners.length; i++) {
      const [a, b, c] = [corners[0], corners[i - 1], corners[i]];
      const isFlipped = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) < 0;  // Every face must look up.
      for (const [x, z] of isFlipped ? [a, b, c] : [a, c, b]) {
        block.position.push(x, groundAt(this.city.terrain, x, z) + LIFT_M, z);
        block.colour.push(...colour);
      }
    }
  }

  toMeshes(surroundings: Surroundings): Mesh[] {
    const material = new MeshStandardMaterial({
      vertexColors: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16,
    });
    surroundings.apply(material);
    return [...this.blocks.values()].map(({ position, colour }) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
      geometry.setAttribute("color", new Float32BufferAttribute(colour, 3));
      geometry.computeVertexNormals();
      const mesh = new Mesh(geometry, material);
      mesh.receiveShadow = true;
      mesh.renderOrder = 2;
      return mesh;
    });
  }
}

const STEM_M = 0.25;
const HEAD_LONG_M = 1.5;

/** Sign 813, seen from behind its tail: forward, then to the right. Sizes from p. 412. */
function paintArrow(painter: Painter, { x, z, turn }: Spot, ways: readonly Way[], scale: number): void {
  const pose = { x, z, dx: Math.cos(turn), dz: Math.sin(turn) };
  const draw = (corners: readonly (readonly [number, number])[]): void => painter.shape(pose, corners.map(([ahead, across]) => [ahead * scale, across * scale]), WHITE);
  const goesStraight = ways.includes("straight"), bends = ways.filter((way) => way !== "straight");
  // An arrow that only bends stands beside the middle of the lane, so that the whole sign is centred in it.
  const shift = !goesStraight && bends.length === 1 ? (bends[0] === "right" ? -0.8 : 0.8) : 0;
  const half = STEM_M / 2, tip = bends.length > 0 ? 3.6 : 2.4;
  if (goesStraight) {
    draw([[0, shift - half], [tip - HEAD_LONG_M + 0.1, shift - half], [tip - HEAD_LONG_M + 0.1, shift + half], [0, shift + half]]);
    draw([[tip - HEAD_LONG_M, shift - 0.55], [tip, shift], [tip - HEAD_LONG_M + 0.1, shift]]);
    draw([[tip - HEAD_LONG_M + 0.1, shift], [tip, shift], [tip - HEAD_LONG_M, shift + 0.55]]);
  }
  for (const way of bends) {
    const side = way === "right" ? 1 : -1, wide = goesStraight ? 0.16 : 0.1875, out = goesStraight ? 0.3 : 0.37, round = 0.85;
    const at = (ahead: number, across: number): [number, number] => [ahead + (goesStraight ? 0.5 : 0), shift + across * side];
    draw([at(0, -wide), at(out, -wide), at(out, wide), at(0, wide)]);
    for (let i = 0; i < 5; i++) {
      const [a, b] = [i, i + 1].map((step) => (step / 5) * (Math.PI / 2)), near = round - wide, far = round + wide;
      const on = (angle: number, radius: number): [number, number] => at(out + Math.sin(angle) * radius, round - Math.cos(angle) * radius);
      draw([on(a, far), on(b, far), on(b, near), on(a, near)]);
    }
    draw([at(out + round - 0.4, round - 0.06), at(out + round, round + 0.92), at(out + round + 0.4, round - 0.06)]);
  }
}

function paintStroke(painter: Painter, { dash: [paint, gap], wide, line }: Stroke): void {
  let start = 0, run = 0;
  const step = paint + gap;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, az, bx, bz] = line.subarray(i, i + 4), length = Math.hypot(bx - ax, bz - az);
    if (length === 0) continue;
    const dx = (bx - ax) / length, dz = (bz - az) / length;
    const piece = (from: number, to: number): void => {
      const middle = (from + to) / 2;
      painter.bar({ x: ax + dx * middle, z: az + dz * middle, dx, dz }, to - from, wide, 0, WHITE);
    };
    if (step === 0) {
      // Long solid lines are cut so that they follow the hills.
      for (let from = 0; from < length; from += 4) piece(from, Math.min(length, from + 4.02));
    } else {
      for (; start < run + length; start += step) {
        const from = Math.max(0, start - run), to = Math.min(length, start + paint - run);
        if (to > from) piece(from, to);
        if (start + paint > run + length) break;
      }
    }
    run += length;
  }
}

/** Covers and old repairs: small things that make a road look used. Placed for looks. */
function paintWear(painter: Painter, road: RoadPiece): void {
  const random = randomFrom(`covers ${road.from}/${road.to}`);
  for (let at = 6 + random() * 20; at < road.lengthM - 4; at += 18 + random() * 40) {
    const pose = poseAt(road.line, at), side = (random() - 0.5) * road.width * 0.5;
    if (random() < 0.6) painter.shape(pose, Array.from({ length: 10 }, (_, i) => [Math.cos(i * 0.628) * 0.34, side + Math.sin(i * 0.628) * 0.34] as const), IRON);
    else painter.bar(pose, 1 + random() * 4, 0.5 + random() * 1.1, side, FRESH_TAR);
  }
}

export function createMarkings(city: City, surroundings: Surroundings): Mesh[] {
  const painter = new Painter(city), { street } = city;
  const poseOf = ({ x, z, turn }: Spot): Pose => ({ x, z, dx: Math.cos(turn), dz: Math.sin(turn) });
  for (const road of city.roads) paintWear(painter, road);
  for (const stroke of street.strokes) paintStroke(painter, stroke);
  for (const { ways, scale, ...spot } of street.arrows) paintArrow(painter, spot, ways, scale);
  for (const line of street.stopLines) painter.bar(poseOf(line), STOP_LINE_M, line.wide, 0, WHITE);
  for (const bay of street.bays) painter.bar(poseOf(bay), BAY_DEEP_M, BAY_LINE_M, 0, WHITE);
  for (const crossing of street.crossings) {
    // Stripes of half a metre with gaps as close to that as the width allows; the outer ones start 20 cm from the kerb.
    const room = crossing.wide - KERB_GAP_M * 2, stripes = Math.max(2, Math.round((room + STRIPE_M) / (STRIPE_M * 2))), step = (room - STRIPE_M) / (stripes - 1);
    for (let i = 0; i < stripes; i++) painter.bar(poseOf(crossing), crossing.deep, STRIPE_M, (i - (stripes - 1) / 2) * step, WHITE);
  }
  return painter.toMeshes(surroundings);
}
