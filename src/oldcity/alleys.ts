import type { StreetLine } from "../data/cityData";
import { randomFrom } from "../data/random";
import { buildAlley, type AlleyPlan } from "./alley";
import type { Mason, Skin } from "../landmarks/mason";
import { cornersOf, type Shape } from "./shapeList";
import { drawShapes, type Stand } from "./draw";

type Cover = AlleyPlan["cover"];
/** The market streets of the Old City and what is above them. The Butchers' Market gets no shops: the map shows no houses beside its line, see docs/landmarks.md. */
const COVERS: Readonly<Record<string, (z: number) => Cover | null>> = {
  "שוק הקצבים": () => "vault",
  // Open in the north, then under arches, and roofed where the three markets begin.
  "בית הבד": (z) => (z < 330 ? "open" : z < 430 ? "arches" : "vault"),
  "דוד": () => "open",
  "הגיא": () => "open",
};
/** The room that people keep in the middle of an alley, and how wide and long the pieces may be. */
export const WAY_M = 2.2;
const WIDE = { least: 2.8, most: 7 }, PIECE = { least: 8, most: 20 }, STEP_M = 1, REACH_M = 4.2, LOOK_M = 0.05, FRAME_M = 0.1;

/** Up to this far behind the line of the shops a house front counts as their wall. A wire reaches less far. */
const BACK_M = 1.3, WIRE_BACK_M = 0.5;

/** A house front beside an alley: how far behind the line of the shops, and how high above the street. */
interface Front { gap: number; top: number }
export interface Alley {
  stand: Stand; length: number; wide: number; cover: Cover; seed: number;
  /** For each metre along: the front to the right (1) and to the left (-1). */
  behind: Readonly<Record<1 | -1, readonly Front[]>>;
  /** The street that the piece lies on: its number, the number of the first point of the stretch, and metres from that point. */
  way: { line: number; point: number; from: number };
}
/** The deepest gap and the lowest house behind a stretch of shops. */
function frontOf({ behind }: Alley, side: 1 | -1, from: number, to: number): Front {
  const fronts = behind[side].slice(Math.floor(from / STEP_M), Math.ceil(to / STEP_M) + 1);
  return { gap: Math.max(...fronts.map(({ gap }) => gap)), top: Math.min(...fronts.map(({ top }) => top)) };
}

const middleOf = (values: readonly number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Cuts the market streets into straight pieces that fit between the houses. `roofAt` gives the level of a roof, or null where the sky is open. */
export function planAlleys(lines: readonly StreetLine[], roofAt: (x: number, z: number) => number | null, level: (x: number, z: number) => number): Alley[] {
  const alleys: Alley[] = [];
  lines.forEach(({ name, kind, line }, index) => {
    const coverAt = name === null || kind !== "walk" ? undefined : COVERS[name];
    if (!coverAt) return;
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax, az, bx, bz] = line.slice(i, i + 4), whole = Math.hypot(bx - ax, bz - az);
      if (whole < PIECE.least) continue;
      const along = [(bx - ax) / whole, (bz - az) / whole] as const, count = Math.max(1, Math.round(whole / 16)), length = Math.min(PIECE.most, whole / count);
      for (let k = 0; k < count; k++) {
        const x = ax + along[0] * k * (whole / count), z = az + along[1] * k * (whole / count), cover = coverAt(z);
        const wallOn = (side: number): { nearest: number; usual: number; found: readonly { away: number; top: number }[] } => {
          const found = Array.from({ length: Math.floor(length / STEP_M) + 1 }, (_, n) => {
            const px = x + along[0] * n * STEP_M, pz = z + along[1] * n * STEP_M;
            for (let away = 0; away < REACH_M; away += LOOK_M) {
              const roof = roofAt(px - along[1] * side * away, pz + along[0] * side * away);
              if (roof !== null) return { away: Math.max(0, away - LOOK_M), top: roof - level(px, pz) };
            }
            return { away: REACH_M, top: 0 };
          });
          // Window frames stand out from the wall by a few centimetres.
          const aways = found.map(({ away }) => away);
          return { nearest: Math.max(0, Math.min(...aways) - FRAME_M), usual: middleOf(aways), found };
        };
        const right = wallOn(1), left = wallOn(-1), wide = Math.min(WIDE.most, right.nearest + left.nearest);
        // Shops need a wall behind them on both sides.
        if (!cover || length < PIECE.least || wide < WIDE.least || [right, left].some(({ nearest, usual }) => usual - nearest > BACK_M || usual >= REACH_M)) continue;
        const fronts = ({ nearest, found }: ReturnType<typeof wallOn>): Front[] => found.map(({ away, top }) => ({ gap: away >= REACH_M ? Infinity : away - nearest, top }));
        const shift = (right.nearest - left.nearest) / 2;
        alleys.push({ stand: { x: x - along[1] * shift, y: 0, z: z + along[0] * shift, along }, length, wide, cover, seed: Math.floor(randomFrom(`alley ${name} ${i} ${k}`)() * 1000), behind: { 1: fronts(right), [-1]: fronts(left) } as Alley["behind"], way: { line: index, point: i, from: k * (whole / count) } });
      }
    }
  });
  return alleys;
}

/** The streets as people walk them: narrow where there are shops, and through the middle between the stalls. */
export function throughAlleys(lines: readonly StreetLine[], alleys: readonly Alley[]): StreetLine[] {
  return lines.map((street, index) => {
    const own = alleys.filter(({ way }) => way.line === index);
    if (own.length === 0) return street;
    const { line } = street, spots: number[] = [];
    let isMoved = false;
    for (let i = 0; i < line.length; i += 2) {
      const pieces = own.filter(({ way }) => way.point === i).sort((a, b) => a.way.from - b.way.from), whole = Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]);
      // A corner that an alley begins or ends at moves with it.
      if (!isMoved && pieces[0]?.way.from !== 0) spots.push(line[i], line[i + 1]);
      for (const { stand: { x, z, along }, length } of pieces) spots.push(x, z, x + along[0] * length, z + along[1] * length);
      const last = pieces.at(-1);
      isMoved = last !== undefined && last.way.from + last.length > whole - 0.1;
    }
    return { ...street, isBusy: true, width: WAY_M, line: Float32Array.from(spots) };
  });
}

/** What is left of a line outside the alleys: the shops take the place of a fence. */
export function outsideAlleys(line: Float32Array, alleys: readonly Alley[]): Float32Array[] {
  const parts: number[][] = [[]];
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, az, bx, bz] = line.slice(i, i + 4), count = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5));
    for (let n = i === 0 ? 0 : 1; n <= count; n++) {
      const x = ax + ((bx - ax) * n) / count, z = az + ((bz - az) * n) / count;
      if (!isInAlley(alleys, x, z)) parts[parts.length - 1].push(x, z);
      else if (parts[parts.length - 1].length > 0) parts.push([]);
    }
  }
  // Most lines are nowhere near and stay as they are, with few points.
  return parts.length === 1 ? [line] : parts.filter((part) => part.length > 3).map((part) => Float32Array.from(part));
}

/** How far roofs and wires run into the walls. */
const INTO_WALL_M = 0.4;
const isWire = (shape: Shape, wide: number): shape is Extract<Shape, { kind: "face" }> => shape.kind === "face" && [-1, 1].every((side) => shape.corners.some(([, up, out]) => up > 3 && out * side > wide / 2 - 0.01));

/** Segments of a round vault, as the mason draws them. */
export const VAULT_STEPS = { high: 8, low: 5 } as const;

/** The stone front at the end of a vault. It also closes the opening between two vaults that differ in width. */
function frontOfVault({ half, spring, rise, skin, tint }: Extract<Shape, { kind: "vault" }>, at: number, count: number): Shape[] {
  const radius = (half * half + rise * rise) / (2 * rise), reach = Math.asin(Math.min(1, half / radius)), thick = 0.7;
  const bow = (i: number, more: number): readonly [number, number, number] => {
    const angle = -reach + (i / count) * reach * 2;
    return [at, spring - 0.05 + rise - radius + Math.cos(angle) * (radius + more), Math.sin(angle) * (radius + more)];
  };
  return Array.from({ length: count }, (_, i) => [1, -1].map((facing): Shape => ({ kind: "face", skin, tint, facing: [facing, 0, 0], corners: [bow(i, 0), bow(i + 1, 0), bow(i + 1, thick), bow(i, thick)] }))).flat();
}

const STONE = [0.62, 0.55, 0.44] as const, BACK = { shop: [0, 3.2], underVault: [0, 4.35], arch: [2.9, 3.7], lintel: [3.2, 4.4] } as const;
/** How far the front, the lintels and the backs stay behind the end of a roof. Faces in one plane would flicker. */
const INSET = { front: 0.02, lintel: 0.05, back: 0.08 } as const;
/** How far a lintel reaches past an opening, and the width of the pillar that holds an end without a house. */
const REST_M = 1.3, PILLAR_M = 0.45;
export function shapesOf(alley: Alley, detail: AlleyPlan["detail"]): Shape[] {
  const { length, wide, cover, seed } = alley, backs: Shape[] = [], margin = cover === "vault" ? INSET.back : 0;
  const hasHouse = (side: 1 | -1, from: number, to: number, tall: number): boolean => {
    const { gap, top: roof } = frontOf(alley, side, from, to), isWire = to - from < 0.5;
    if (gap > (isWire ? WIRE_BACK_M : BACK_M) || roof < tall) return false;
    if (isWire) return true;
    // Where the house stands back, stone closes the gap behind a shop, and a stone beam carries the foot of an arch.
    const [bottom, top] = to - from < 1 ? BACK.arch : cover === "vault" ? BACK.underVault : BACK.shop;
    const [near, far] = [side * (wide / 2 + 0.02), side * (wide / 2 + gap + 0.2)];
    if (gap > 0.1) backs.push({ kind: "box", skin: "rough", tint: STONE, along: [Math.max(margin, from - 0.14), Math.min(length - margin, to + 0.14)], out: [Math.min(near, far), Math.max(near, far)], bottom, top });
    return true;
  };
  // The roof runs into the walls, so that no light falls through beside it.
  const shapes = buildAlley({ length, wide, cover, seed, detail, hasHouse }).map((shape) => (shape.kind === "vault" ? { ...shape, half: shape.half + INTO_WALL_M } : isWire(shape, wide) ? { ...shape, corners: shape.corners.map(([along, up, out]) => [along, up, out + Math.sign(out) * WIRE_BACK_M] as const) } : shape));
  if (cover !== "vault") return [...shapes, ...backs];
  // The roof begins and ends where houses stand on both sides. Over a side lane, and where a house stands back, a stone lintel carries it.
  const isOpen = (side: 1 | -1, at: number): boolean => { const front = alley.behind[side][at]; return front.gap > BACK_M || front.top < 3.4; };
  const metres = alley.behind[1].map((_, at) => at), roofed = metres.filter((at) => !isOpen(1, at) && !isOpen(-1, at)), start = roofed[0] * STEP_M, end = Math.min(length, roofed[roofed.length - 1] * STEP_M);
  const ends = [start < STEP_M ? 0 : start, end > length - STEP_M ? length : end] as const;
  const lintels = ([-1, 1] as const).flatMap((side) => {
    const [near, far] = [side * (wide / 2 - 0.05), side * (wide / 2 + 0.5)], out = [Math.min(near, far), Math.max(near, far)] as const, [bottom, top] = BACK.lintel;
    const box = (along: readonly [number, number], from: number, to: number, slim = 0): Shape => ({ kind: "box", skin: "ashlar", tint: STONE, along, out: [out[0] + slim, out[1] - slim], bottom: from, top: to });
    // One lintel over each opening, however long, so that no two lie in the same place.
    const spans: [number, number][] = [];
    for (const at of metres.filter((at) => at * STEP_M > ends[0] && at * STEP_M < ends[1] && (isOpen(side, at) || alley.behind[side][at].gap > 0.3))) {
      const from = Math.max(ends[0] + INSET.lintel, at * STEP_M - REST_M), to = Math.min(ends[1] - INSET.lintel, at * STEP_M + REST_M), last = spans.at(-1);
      if (last && from <= last[1]) last[1] = to;
      else spans.push([from, to]);
    }
    return spans.flatMap(([from, to]): Shape[] => {
      const hasRest = (at: number): boolean => { const { gap, top: roof } = alley.behind[side][Math.min(metres.length - 1, Math.round(at / STEP_M))]; return gap <= 0.3 && roof >= bottom; };
      const pillars = [...(hasRest(from) ? [] : [[from + 0.02, from + PILLAR_M] as const]), ...(hasRest(to) ? [] : [[to - PILLAR_M, to - 0.02] as const])];
      const under: Shape = { kind: "face", skin: "ashlar", tint: STONE, facing: [0, -1, 0], corners: [[from, bottom, out[0]], [to, bottom, out[0]], [to, bottom, out[1]], [from, bottom, out[1]]] };
      return [box([from, to], bottom, top), under, ...pillars.map((along) => box(along, 0, bottom + 0.05, 0.03))];
    });
  });
  const isUnderRoof = (shape: Shape): boolean => {
    const corners = cornersOf(shape), along = corners.map(([a]) => a), isOverTheWay = Math.min(...corners.map(([, up]) => up)) > 2.4 && Math.min(...corners.map(([, , out]) => out)) < 0;
    return !isOverTheWay || Math.max(...corners.map(([, , out]) => out)) < 0 || (Math.min(...along) >= ends[0] - 0.01 && Math.max(...along) <= ends[1] + 0.01);
  };
  return [...backs, ...lintels, ...shapes.flatMap((shape) => {
    if (shape.kind !== "vault" || shape.to[0] - shape.from[0] < 1) return isUnderRoof(shape) ? [shape] : [];
    return [{ ...shape, from: [ends[0], 0] as const, to: [ends[1], 0] as const }, ...[ends[0] + INSET.front, ends[1] - INSET.front].flatMap((at) => frontOfVault(shape, at, VAULT_STEPS[detail]))];
  })];
}

/** Cloth lets light through only where it hangs over the way. Heaps and signs are solid. */
const skinOf = ({ kind, skin, ...shape }: Shape): Skin => (skin === "sheet" && !(kind === "face" && "facing" in shape && shape.facing[1] > 0.5) ? "trim" : skin);
/** Draws an alley on level ground. The caller lets it follow the street. */
export const drawAlley = (mason: Mason, alley: Alley, detail: AlleyPlan["detail"]): void => drawShapes(mason, shapesOf(alley, detail), alley.stand, skinOf);

const inAlley = ({ stand, length, wide }: Alley, x: number, z: number): { out: number; along: number; side: 1 | -1 } | null => {
  const dx = x - stand.x, dz = z - stand.z, along = dx * stand.along[0] + dz * stand.along[1], across = dz * stand.along[0] - dx * stand.along[1], out = Math.abs(across);
  return along > 0 && along < length && out < wide / 2 + 0.3 ? { out, along, side: across > 0 ? 1 : -1 } : null;
};
/** How high the shops of a market street, or its roof, cover the walls beside a point. */
export const coveredUpTo = (alleys: readonly Alley[], x: number, z: number): number => Math.max(0, ...alleys.filter((alley) => inAlley(alley, x, z)).map(({ cover }) => (cover === "vault" ? 5.4 : 3.2)));
export const isInAlley = (alleys: readonly Alley[], x: number, z: number): boolean => alleys.some((alley) => inAlley(alley, x, z) !== null);
/** Whether a point is among the counters beside the way. */
export const isStall = (alleys: readonly Alley[], x: number, z: number, margin: number): boolean => alleys.some((alley) => { const here = inAlley(alley, x, z); return here !== null && here.out > WAY_M / 2 - margin && frontOf(alley, here.side, here.along, here.along).gap <= BACK_M; });
