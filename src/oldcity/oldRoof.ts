import type { Shape } from "./shapeList";
export interface RoofPlan { wide: number; deep: number; seed: number; detail: "low" | "high" }
function mulberry32(a: number): () => number {
  return () => { let t = (a += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function buildOldRoof(plan: RoofPlan): Shape[] {
  const { wide, deep, seed, detail } = plan, rand = mulberry32(seed >>> 0), shapes: Shape[] = [];
  const stone: [number, number, number] = [0.82, 0.78, 0.70], dark: [number, number, number] = [0.65, 0.60, 0.52], metal: [number, number, number] = [0.75, 0.75, 0.78];
  const paraH = 0.4 + rand() * 0.5;
  const walls: [number, number, number, number, number, number][] = [[0,0,wide,0,wide/2,-1],[0,deep,wide,deep,wide/2,deep+1],[0,0,0,deep,-1,deep/2],[wide,0,wide,deep,wide+1,deep/2]];
  for (const [fx,fy,tx,ty,ox,oy] of walls) shapes.push({ kind: "wall", skin: "ashlar", tint: stone, from: [fx,fy], to: [tx,ty], outer: [ox,oy], bottom: 0, top: paraH });
  if (rand() < 0.60) {
    const n = Math.max(wide, deep) > Math.min(wide, deep) * 1.5 || rand() < 0.25 ? 2 : 1, isAlong = wide >= deep;
    for (let d = 0; d < n; d++) {
      const maxR = Math.min(Math.min(wide, deep) * 0.42, Math.max(wide, deep) * (n === 2 ? 0.22 : 0.42)), radius = Math.min(3.4, maxR * (0.72 + rand() * 0.28));
      if (radius < 0.6) continue;
      const m = radius + 0.3; if (wide < 2*m || deep < 2*m) continue;
      const place = (size: number, isRow: boolean): number => (isRow && n === 2 ? size * (0.27 + d * 0.46) : size / 2 + (rand() - 0.5) * Math.min(1.5, size - 2 * m));
      const cx = place(wide, isAlong), cy = place(deep, !isAlong), h = radius*(0.5 + rand()*0.16);
      shapes.push({ kind: "turned", skin: "ashlar", tint: stone, middle: [cx,cy], sides: 8, profile: [[radius,0],[radius*0.87,h*0.5],[radius*0.5,h*0.87],[0,h]] });
    }
  }
  if (detail === "high") {
    for (let e = 0, extras = Math.floor(rand()*3); e < extras; e++) {
      const k = Math.floor(rand()*4), sx = k===1?1:k===3?1.2:0.8, sy = k===1?1:k===3?1:0.6;
      const mx = 0.4 + rand()*Math.max(0,wide-sx-0.8), my = 0.4 + rand()*Math.max(0,deep-sy-0.8);
      if (mx+sx > wide-0.2 || my+sy > deep-0.2) continue;
      if (k===0) shapes.push({ kind: "box", skin: "metal", tint: metal, along: [mx,mx+sx], out: [my,my+sy], bottom: 0, top: 0.3 });
      else if (k===1) shapes.push({ kind: "box", skin: "metal", tint: [0.6,0.6,0.65], along: [mx,mx+sx], out: [my,my+sy], bottom: 0, top: 1.2 });
      else if (k===2) { const r=0.35; if (mx+r>wide-0.2||my+r>deep-0.2||mx-r<0.2||my-r<0.2) continue; shapes.push({ kind: "turned", skin: "metal", tint: [0.8,0.8,0.85], middle: [mx+r,my+r], sides: 6, profile: [[r,0],[r*0.8,0.05],[0.08,0.12]] }); }
      else shapes.push({ kind: "box", skin: "ashlar", tint: dark, along: [mx,mx+sx], out: [my,my+sy], bottom: 0, top: 1.5 });
    }
  }
  return shapes;
}
