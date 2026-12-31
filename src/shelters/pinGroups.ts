// Written by Gemini for this map.

/** Pixels on the screen. */
export interface Spot { x: number; y: number }
/** x and y: the middle of its pins. members: their places in the list that came in. */
export interface PinGroup extends Spot { members: readonly number[] }

interface Node { x: number; y: number; sx: number; sy: number; members: number[]; near: number; nearD2: number; alive: boolean }

/** null: not on the screen. apart: the least distance between two groups, 44 for a finger. Joins the two nearest groups until none are too close. */
export function groupPins(spots: readonly (Spot | null)[], apart: number): PinGroup[] {
  const nodes: Node[] = [];
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    if (s) nodes.push({ x: s.x, y: s.y, sx: s.x, sy: s.y, members: [i], near: -1, nearD2: Infinity, alive: true });
  }
  const n = nodes.length, limit2 = apart * apart;
  const refresh = (i: number): void => {
    const a = nodes[i];
    let best = -1, bestD2 = Infinity;
    for (let j = 0; j < n; j++) {
      if (j === i || !nodes[j].alive) continue;
      const dx = a.x - nodes[j].x, dy = a.y - nodes[j].y, d2 = dx * dx + dy * dy;
      if (d2 < bestD2 - 1e-9) { bestD2 = d2; best = j; }
    }
    a.near = best;
    a.nearD2 = bestD2;
  };
  for (let i = 0; i < n; i++) refresh(i);
  for (;;) {
    let a = -1, bestD2 = limit2 - 1e-9;
    for (let i = 0; i < n; i++) if (nodes[i].alive && nodes[i].nearD2 < bestD2 - 1e-9) { bestD2 = nodes[i].nearD2; a = i; }
    if (a < 0) break;
    let b = nodes[a].near;
    if (b < a) { const t = a; a = b; b = t; }
    const ga = nodes[a], gb = nodes[b];
    ga.sx += gb.sx;
    ga.sy += gb.sy;
    ga.members.push(...gb.members);
    ga.x = ga.sx / ga.members.length;
    ga.y = ga.sy / ga.members.length;
    gb.alive = false;
    refresh(a);
    for (let i = 0; i < n; i++) {
      if (!nodes[i].alive || i === a) continue;
      if (nodes[i].near === a || nodes[i].near === b) { refresh(i); continue; }
      const dx = nodes[i].x - ga.x, dy = nodes[i].y - ga.y, d2 = dx * dx + dy * dy;
      if (d2 < nodes[i].nearD2 - 1e-9) { nodes[i].near = a; nodes[i].nearD2 = d2; }
    }
  }
  return nodes.filter((g) => g.alive).map(({ x, y, members }) => ({ x, y, members }));
}
