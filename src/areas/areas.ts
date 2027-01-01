export type AreaLayer = "ages" | "immigrants";
export interface Area {
  id: string; name: string;
  /** True when the source has no neighbourhood for it and the name is two streets. */
  isNamedByStreets: boolean;
  /** Areas that the source counts together with this one (publishedWith). */
  others: readonly string[];
  residents: number | null;
  /** 0-4, 5-9, 10-14, 15-19, 20-64, 65 and up. Null when any of them is missing. */
  ages: readonly number[] | null;
  childrenPct: number | null; over65Pct: number | null; bornAbroadPct: number | null; since2002Pct: number | null;
  /** Metres: x, z, x, z. */
  rings: readonly (readonly number[])[];
  /** Open lines, x, z, x, z: the rings without the cut where one part of the map ends and the next one begins. */
  borders: readonly (readonly number[])[];
}
export interface Credit { text: string; url: string; /** Null when the source gives no address for it. */ licenceUrl: string | null }
export interface AreaSet { layer: AreaLayer; asOf: string; /** First the numbers, then the names. */ credits: readonly Credit[]; areas: readonly Area[] }
export interface Painter { fillStyle: unknown; strokeStyle: unknown; lineWidth: number; beginPath(): void; moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; closePath(): void; fill(): void; stroke(): void }

/** From this value on the next colour starts. Five colours. */
export const STEPS: Readonly<Record<AreaLayer, readonly number[]>> = { ages: [15, 25, 33, 40], immigrants: [2, 5, 12, 20] };

interface Raw { id: string; name?: string; nameFrom?: string; publishedWith?: string[]; residents?: number | null; childrenPct?: number | null; over65Pct?: number | null; bornAbroadPct?: number | null; since2002Pct?: number | null; age0to4?: number | null; age5to9?: number | null; age10to14?: number | null; age15to19?: number | null; age20to64?: number | null; age65up?: number | null; rings?: number[][] }
interface Source { title?: string; asOf?: string; url?: string; licenceUrl?: string; publisher?: string; isDemo?: boolean }
interface File { source?: Source; namesSource?: Source; areas?: Raw[] }
interface Box { x0: number; z0: number; x1: number; z1: number; ring: readonly number[] }
const index = new WeakMap<AreaSet, readonly { area: Area; boxes: readonly Box[] }[]>();
const num = (v: number | null | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const boxOf = (ring: readonly number[]): Box => { const xs = ring.filter((_, i) => i % 2 === 0), zs = ring.filter((_, i) => i % 2 === 1); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), ring }; };

/** An address that is safe to put in a link. */
const address = (url: string | undefined): string => { if (!url || !/^https:\/\/\S+$/.test(url)) throw new Error("the source has no address"); return url; };

/** An area that lies in two files was cut along a straight line, and there it has no border. Borders with other areas on that line stay. */
function bordersOf(parts: readonly { ring: readonly number[]; file: number }[]): number[][] {
  type Edge = { file: number; axis: 0 | 1; at: number; from: number; to: number };
  const straight = (a: readonly number[], b: readonly number[], file: number): Edge | null => {
    const axis = a[0] === b[0] ? 0 : a[1] === b[1] ? 1 : null;
    return axis === null ? null : { file, axis, at: a[axis], from: Math.min(a[1 - axis], b[1 - axis]), to: Math.max(a[1 - axis], b[1 - axis]) };
  };
  const corners = parts.map(({ ring }) => Array.from({ length: ring.length / 2 }, (_, i) => [ring[i * 2], ring[i * 2 + 1]]));
  const edges = parts.flatMap(({ file }, n) => corners[n].flatMap((a, i, all) => straight(a, all[(i + 1) % all.length], file) ?? []));
  return parts.flatMap(({ file }, n) => {
    const lines: number[][] = [];
    let open: number[] | null = null;
    corners[n].forEach((a, i, all) => {
      const b = all[(i + 1) % all.length], own = straight(a, b, file);
      const cuts = own ? edges.filter((e) => e.file !== file && e.axis === own.axis && e.at === own.at && e.to > own.from && e.from < own.to) : [];
      // Walks from a to b and leaves out what the other file has too. `t` is the share of the way.
      const along = own && ((v: number): number => (v - a[1 - own.axis]) / (b[1 - own.axis] - a[1 - own.axis]));
      const gaps = along ? cuts.map(({ from, to }) => [along(from), along(to)].sort((p, q) => p - q)).sort((p, q) => p[0] - q[0]) : [];
      const spot = (t: number): number[] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      let t = 0;
      for (const [start, end] of [...gaps, [1, 1]]) {
        if (start > t) { open ??= (lines[lines.length] = [...spot(t)]); open.push(...spot(start)); }
        if (end > start) open = null;
        t = Math.max(t, end);
      }
    });
    return lines;
  });
}

/** One file for each part of the map. An area that lies in two of them is one area. Throws on made-up data and on other files. */
export function readAreas(layer: AreaLayer, files: readonly unknown[]): AreaSet {
  const byId = new Map<string, { area: Area; parts: { ring: number[]; file: number }[] }>();
  let asOf = "", credits: Credit[] = [];
  files.forEach((raw, n) => {
    const file = raw as File | null;
    if (file === null || typeof file !== "object" || !Array.isArray(file.areas) || !file.source || !file.namesSource) throw new Error("this is not an area file");
    if (file.source.isDemo === true || file.namesSource.isDemo === true) throw new Error("made-up data");
    if (n === 0) { asOf = String(file.source.asOf ?? ""); credits = [file.source, file.namesSource].map((s) => ({ text: `${String(s.publisher ?? "")} · ${String(s.title ?? "")}`.trim(), url: address(s.url), licenceUrl: s.licenceUrl === undefined ? null : address(s.licenceUrl) })); }
    for (const a of file.areas) {
      const parts = (a.rings ?? []).map((ring) => ({ ring: ring.map((v) => v / 10), file: n })); // the files are in decimetres, the map in metres
      const had = byId.get(a.id);
      if (had !== undefined) { had.parts.push(...parts); continue; }
      const six = [a.age0to4, a.age5to9, a.age10to14, a.age15to19, a.age20to64, a.age65up].map(num);
      byId.set(a.id, { parts, area: {
        id: a.id, name: a.name ?? "", isNamedByStreets: a.nameFrom === "streets", others: a.publishedWith ?? [],
        residents: num(a.residents), ages: six.every((v) => v !== null) ? (six as number[]) : null,
        childrenPct: num(a.childrenPct), over65Pct: num(a.over65Pct), bornAbroadPct: num(a.bornAbroadPct), since2002Pct: num(a.since2002Pct), rings: [], borders: [],
      } });
    }
  });
  const areas = [...byId.values()].map(({ area, parts }) => ({ ...area, rings: parts.map(({ ring }) => ring), borders: bordersOf(parts) }));
  const set: AreaSet = { layer, asOf, credits, areas };
  index.set(set, areas.map((area) => ({ area, boxes: area.rings.map(boxOf) })));
  return set;
}
const inside = (ring: readonly number[], x: number, z: number): boolean => { let hit = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) { const xi = ring[i], zi = ring[i + 1], xj = ring[j], zj = ring[j + 1]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit; }
  return hit; };
export function areaAt(set: AreaSet, x: number, z: number): Area | null {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  for (const { area, boxes } of index.get(set) ?? []) for (const b of boxes) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && inside(b.ring, x, z)) return area;
  return null;
}
/** 0 to 4, or null without a number. */
export function stepOf(layer: AreaLayer, area: Area): number | null {
  const value = layer === "ages" ? area.childrenPct : area.since2002Pct;
  if (value === null) return null;
  let step = 0;
  for (const edge of STEPS[layer]) if (value >= edge) step += 1;
  return step;
}
export function paintAreas(set: AreaSet, into: Painter, toPixel: (x: number, z: number) => readonly [number, number], look: { steps: readonly string[]; none: string; line: string; lineWidth: number }): void {
  const path = (line: readonly number[]): void => { into.beginPath(); for (let i = 0; i < line.length; i += 2) { const [px, pz] = toPixel(line[i], line[i + 1]); if (i === 0) into.moveTo(px, pz); else into.lineTo(px, pz); } };
  // Every ring is filled on its own: parts of one area overlap by a few metres, and one path would leave holes.
  for (const area of set.areas) {
    const step = stepOf(set.layer, area);
    into.fillStyle = step === null ? look.none : look.steps[step];
    for (const ring of area.rings) { path(ring); into.closePath(); into.fill(); }
  }
  into.strokeStyle = look.line; into.lineWidth = look.lineWidth;
  for (const area of set.areas) for (const line of area.borders) { path(line); into.stroke(); }
}
