// Places where facts from different sources sit side by side. The idea comes from Living Boston, rules.ts, MIT,
// Copyright (c) 2026 Living Boston contributors: a notice points at its facts and never claims one caused another.
export type Topic = "calls" | "not-cleaned" | "children" | "contradiction";
/** amount: calls to the city, hours since a street was cleaned, children in a kindergarten, or 1 for a contradiction. x and z in metres. */
export interface Fact { id: string; topic: Topic; x: number; z: number; amount: number; source: string; asOf: string }
/** weight: 0 to 1. evidence: ids of the facts it rests on. */
export interface Notice { id: string; topics: readonly Topic[]; x: number; z: number; weight: number; text: string; evidence: readonly string[] }

const CALLS_RADIUS = 150, KIDS_RADIUS = 60, CONTRADICTION_RADIUS = 120, MIN_CALLS = 12, DIRTY_HOURS = 72, CELL = 120;

const gridKey = (x: number, z: number): string => `${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`;
const close = (a: Fact, b: Fact, r: number): boolean => Math.hypot(a.x - b.x, a.z - b.z) <= r;

export function findNotices(facts: readonly Fact[], most = 5): Notice[] {
  if (most <= 0) return [];
  const grid = new Map<string, Fact[]>();
  for (const f of facts) {
    const k = gridKey(f.x, f.z);
    const cell = grid.get(k);
    if (cell === undefined) grid.set(k, [f]); else cell.push(f);
  }
  const around = (x: number, z: number, r: number): Fact[] => {
    const found: Fact[] = [], span = Math.ceil(r / CELL);
    for (let i = -span; i <= span; i += 1) for (let j = -span; j <= span; j += 1) {
      const cell = grid.get(`${Math.floor(x / CELL) + i}:${Math.floor(z / CELL) + j}`);
      if (cell !== undefined) for (const f of cell) if (Math.hypot(f.x - x, f.z - z) <= r) found.push(f);
    }
    return found;
  };
  // How many calls a place like this gets anyway, so a busy city does not light up.
  let positive = 0;
  const xs: number[] = [], zs: number[] = [];
  for (const f of facts) {
    if (Number.isFinite(f.x) && Number.isFinite(f.z)) { xs.push(f.x); zs.push(f.z); } // one fact without a place must not silence the rest
    if (f.topic === "calls" && f.amount > 0) positive += f.amount; // calls, not facts
  }
  // The size of the city, from the middle of the facts, so one fact far outside cannot make a busy city look quiet.
  xs.sort((a, b) => a - b); zs.sort((a, b) => a - b);
  const at = (a: number[], part: number): number => a.length === 0 ? 0 : a[Math.floor((a.length - 1) * part)];
  const cityArea = Math.max(1e6, (at(xs, 0.95) - at(xs, 0.05)) * (at(zs, 0.95) - at(zs, 0.05)));
  const usual = positive * (Math.PI * CALLS_RADIUS * CALLS_RADIUS) / cityArea;
  const notices: Notice[] = [], heft = new Map<Notice, number>(); // heft has no ceiling, so the longest wait stays first
  const add = (topics: Topic[], x: number, z: number, weight: number, text: string, evidence: Fact[]): void => {
    const ids = evidence.map((f) => f.id).sort();
    const notice = { id: `${topics.slice().sort().join("+")}@${evidence[0].id}`, topics, x, z, weight: Math.min(1, Math.max(0.01, weight)), text, evidence: ids };
    notices.push(notice);
    heft.set(notice, weight);
  };
  for (const dirty of facts) {
    if (dirty.topic !== "not-cleaned" || dirty.amount < DIRTY_HOURS) continue;
    const near = around(dirty.x, dirty.z, CALLS_RADIUS);
    const calls = near.filter((f) => f.topic === "calls" && f.amount > 0);
    const callCount = calls.reduce((sum, f) => sum + f.amount, 0); // calls, not facts: one report can be many calls
    if (callCount >= MIN_CALLS && callCount > 2 * usual) {
      const hours = Math.round(dirty.amount);
      add(["calls", "not-cleaned"], dirty.x, dirty.z, 0.45 + callCount / 500 + hours / 500,
        `${callCount} פניות סביב רחוב שלא נוקה ${hours} שעות.`, [dirty, ...calls]);
    }
    const kids = near.filter((f) => f.topic === "children" && f.amount > 0 && close(f, dirty, KIDS_RADIUS));
    if (kids.length > 0) {
      const kid = kids.sort((a, b) => a.id < b.id ? -1 : 1)[0], hours = Math.round(dirty.amount);
      add(["children", "not-cleaned"], dirty.x, dirty.z, hours / 120,
        `גן ילדים ליד רחוב שלא נוקה ${hours} שעות.`, [dirty, kid]);
    }
  }
  // Contradictions: three or more in one small place.
  const contradictions = facts.filter((f) => f.topic === "contradiction" && f.amount > 0).sort((a, b) => (a.id < b.id ? -1 : 1)); // by id, so the order of the facts does not matter
  // The fullest place first, so that no crowd is split between two of its edges.
  for (let left = contradictions; ;) {
    let group: Fact[] = [], middle: Fact | null = null;
    for (const seed of left) {
      const near = left.filter((f) => close(f, seed, CONTRADICTION_RADIUS));
      if (near.length > group.length) [group, middle] = [near, seed];
    }
    if (!middle || group.length < 3) break;
    const taken = new Set(group);
    left = left.filter((f) => !taken.has(f));
    add(["contradiction"], middle.x, middle.z, 0.3 + group.length / 20, `${group.length} סתירות באותו מקום.`, group);
  }
  // One notice per place, the heaviest first.
  notices.sort((a, b) => (heft.get(b) ?? 0) - (heft.get(a) ?? 0) || (a.id < b.id ? -1 : 1));
  const kept: Notice[] = [], taken = new Set<string>(), seen = new Map<string, Set<string>>();
  for (const n of notices) {
    // One notice per place: the same crowd or the same kindergarten is one story, however many streets point at it.
    const kind = n.topics.slice().sort().join("+");
    if ((taken.has(kind) && n.evidence.some((id) => seen.get(kind)?.has(id))) || kept.some((k) => Math.hypot(k.x - n.x, k.z - n.z) < 60)) continue;
    kept.push(n);
    const mine = seen.get(kind) ?? new Set<string>();
    for (const id of n.evidence) mine.add(id);
    seen.set(kind, mine); taken.add(kind);
    if (kept.length >= most) break;
  }
  return kept;
}
