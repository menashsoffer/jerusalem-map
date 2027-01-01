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
}
export interface Credit { text: string; url: string }
export interface AreaSet { layer: AreaLayer; asOf: string; /** First the numbers, then the names. */ credits: readonly Credit[]; areas: readonly Area[] }
export interface Painter { fillStyle: unknown; strokeStyle: unknown; lineWidth: number; beginPath(): void; moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; closePath(): void; fill(): void; stroke(): void }

/** From this value on the next colour starts. Five colours. */
export const STEPS: Readonly<Record<AreaLayer, readonly number[]>> = { ages: [15, 25, 33, 40], immigrants: [2, 5, 12, 20] };

interface Raw { id: string; name?: string; nameFrom?: string; publishedWith?: string[]; residents?: number | null; childrenPct?: number | null; over65Pct?: number | null; bornAbroadPct?: number | null; since2002Pct?: number | null; age0to4?: number | null; age5to9?: number | null; age10to14?: number | null; age15to19?: number | null; age20to64?: number | null; age65up?: number | null; rings?: number[][] }
interface Source { title?: string; asOf?: string; url?: string; publisher?: string; isDemo?: boolean }
interface File { source?: Source; namesSource?: Source; areas?: Raw[] }
interface Box { x0: number; z0: number; x1: number; z1: number; ring: readonly number[] }
const index = new WeakMap<AreaSet, readonly { area: Area; boxes: readonly Box[] }[]>();
const num = (v: number | null | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const boxOf = (ring: readonly number[]): Box => { const xs = ring.filter((_, i) => i % 2 === 0), zs = ring.filter((_, i) => i % 2 === 1); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), ring }; };

/** One file for each part of the map. An area that lies in two of them is one area. Throws on made-up data and on other files. */
export function readAreas(layer: AreaLayer, files: readonly unknown[]): AreaSet {
  const byId = new Map<string, { area: Area; rings: number[][] }>();
  let asOf = "", credits: Credit[] = [];
  files.forEach((raw, n) => {
    const file = raw as File | null;
    if (file === null || typeof file !== "object" || !Array.isArray(file.areas) || !file.source || !file.namesSource) throw new Error("this is not an area file");
    if (file.source.isDemo === true || file.namesSource.isDemo === true) throw new Error("made-up data");
    if (n === 0) { asOf = String(file.source.asOf ?? ""); credits = [file.source, file.namesSource].map((s) => ({ text: `${String(s.publisher ?? "")} · ${String(s.title ?? "")}`.trim(), url: String(s.url ?? "") })); }
    for (const a of file.areas) {
      const rings = (a.rings ?? []).map((ring) => ring.map((v) => v / 10)); // the files are in decimetres, the map in metres
      const had = byId.get(a.id);
      if (had !== undefined) { had.rings.push(...rings); continue; }
      const six = [a.age0to4, a.age5to9, a.age10to14, a.age15to19, a.age20to64, a.age65up].map(num);
      byId.set(a.id, { rings, area: {
        id: a.id, name: a.name ?? "", isNamedByStreets: a.nameFrom === "streets", others: a.publishedWith ?? [],
        residents: num(a.residents), ages: six.every((v) => v !== null) ? (six as number[]) : null,
        childrenPct: num(a.childrenPct), over65Pct: num(a.over65Pct), bornAbroadPct: num(a.bornAbroadPct), since2002Pct: num(a.since2002Pct), rings: [],
      } });
    }
  });
  const areas = [...byId.values()].map(({ area, rings }) => ({ ...area, rings }));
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
  const path = (ring: readonly number[]): void => { for (let i = 0; i < ring.length; i += 2) { const [px, pz] = toPixel(ring[i], ring[i + 1]); if (i === 0) into.moveTo(px, pz); else into.lineTo(px, pz); } into.closePath(); };
  // Every ring is filled on its own: parts of one area overlap by a few metres, and one path would leave holes.
  for (const area of set.areas) {
    const step = stepOf(set.layer, area);
    into.fillStyle = step === null ? look.none : look.steps[step];
    for (const ring of area.rings) { into.beginPath(); path(ring); into.fill(); }
  }
  into.strokeStyle = look.line; into.lineWidth = look.lineWidth;
  for (const area of set.areas) for (const ring of area.rings) { into.beginPath(); path(ring); into.stroke(); }
}
