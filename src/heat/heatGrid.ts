export interface HeatPoint { x: number; z: number; weight: number }
export interface Bounds { minX: number; minZ: number; maxX: number; maxZ: number }

export interface HeatCell {
  col: number;
  row: number;
  /** null when hidden because the group is too small. Never 0 instead. */
  value: number | null;
}
export interface HeatGrid { cols: number; rows: number; cellM: number; cells: readonly HeatCell[]; max: number }

/** Light to dark, readable with colour blindness and on pale stone. */
const RAMP: readonly (readonly [number, number, number])[] = [
  [255, 226, 122], [253, 170, 72], [240, 96, 68], [196, 45, 105], [122, 34, 134],
];
const OPACITY = 0.86;

export function heatColour(share: number): readonly [number, number, number] {
  const at = Math.min(Math.max(share, 0), 1) * (RAMP.length - 1);
  const low = Math.min(Math.floor(at), RAMP.length - 2);
  const [from, to] = [RAMP[low], RAMP[low + 1]];
  const mix = (channel: number): number => Math.round(from[channel] + (to[channel] - from[channel]) * (at - low));
  return [mix(0), mix(1), mix(2)];
}

function sumByCell(points: readonly HeatPoint[], bounds: Bounds, cellM: number, cols: number, rows: number): Float64Array {
  const sums = new Float64Array(cols * rows);
  for (const point of points) {
    if (!Number.isFinite(point.weight) || point.weight <= 0) continue;
    if (point.x < bounds.minX || point.x > bounds.maxX || point.z < bounds.minZ || point.z > bounds.maxZ) continue;
    const col = Math.min(Math.floor((point.x - bounds.minX) / cellM), cols - 1);
    const row = Math.min(Math.floor((point.z - bounds.minZ) / cellM), rows - 1);
    sums[row * cols + col] += point.weight;
  }
  return sums;
}

export function buildHeatGrid(
  points: readonly HeatPoint[], bounds: Bounds,
  options: { cellM: number; hideBelow: number; per1000?: readonly HeatPoint[] },
): HeatGrid {
  const { cellM, hideBelow, per1000 } = options;
  if (!(cellM > 0) || bounds.maxX <= bounds.minX || bounds.maxZ <= bounds.minZ) throw new RangeError("The grid needs a cell size and an area");
  const cols = Math.max(1, Math.ceil((bounds.maxX - bounds.minX) / cellM));
  const rows = Math.max(1, Math.ceil((bounds.maxZ - bounds.minZ) / cellM));
  const counts = sumByCell(points, bounds, cellM, cols, rows);
  const people = per1000 && sumByCell(per1000, bounds, cellM, cols, rows);
  let max = 0;
  const cells = Array.from(counts, (count, index): HeatCell => {
    const groupSize = people ? people[index] : count;
    // An empty cell is a true zero; a small group is hidden.
    const isHidden = people ? groupSize < Math.max(hideBelow, 1) : count > 0 && count < hideBelow;
    const value = isHidden ? null : people ? (count / people[index]) * 1000 : count;
    if (value !== null) max = Math.max(max, value);
    return { col: index % cols, row: Math.floor(index / cols), value };
  });
  return { cols, rows, cellM, cells, max };
}

/** Leaves places out of a painted grid. `minX`, `minZ`: the corner of the grid in metres. */
export function clearPlaces(grid: Pick<HeatGrid, "cols" | "rows" | "cellM">, context: CanvasRenderingContext2D, minX: number, minZ: number, rings: readonly ArrayLike<number>[]): void {
  const { width, height } = context.canvas, perX = width / (grid.cols * grid.cellM), perZ = height / (grid.rows * grid.cellM);
  context.save();
  context.globalCompositeOperation = "destination-out";
  context.fillStyle = "#000";
  for (const ring of rings) {
    context.beginPath();
    for (let i = 0; i < ring.length; i += 2) context.lineTo((ring[i] - minX) * perX, (ring[i + 1] - minZ) * perZ);
    context.closePath();
    context.fill();
  }
  context.restore();
}

/** Transparent at zero, light hatch where hidden, soft edges between cells. */
export function paintHeatGrid(grid: HeatGrid, context: CanvasRenderingContext2D): void {
  const { width, height } = context.canvas;
  const cellWidth = width / grid.cols, cellHeight = height / grid.rows;
  context.clearRect(0, 0, width, height);
  for (const { col, row, value } of grid.cells) {
    const x = (col + 0.5) * cellWidth, y = (row + 0.5) * cellHeight;
    if (value === null) {
      context.save();
      context.beginPath();
      context.rect(col * cellWidth, row * cellHeight, cellWidth, cellHeight);
      context.clip();
      context.strokeStyle = "rgba(70,78,92,0.3)";
      context.lineWidth = 1;
      context.beginPath();
      const gap = Math.max(6, Math.round(Math.min(cellWidth, cellHeight) / 5));
      for (let shift = 0; shift <= cellWidth + cellHeight; shift += gap) {
        context.moveTo(col * cellWidth + shift, row * cellHeight);
        context.lineTo(col * cellWidth + shift - cellHeight, (row + 1) * cellHeight);
      }
      context.stroke();
      context.restore();
    } else if (value > 0 && grid.max > 0) {
      const share = value / grid.max, [red, green, blue] = heatColour(share);
      const reach = Math.max(cellWidth, cellHeight) * 0.95;
      const glow = context.createRadialGradient(x, y, 0, x, y, reach);
      const opacity = OPACITY * Math.min(1, 0.35 + share);
      glow.addColorStop(0, `rgba(${red},${green},${blue},${opacity})`);
      glow.addColorStop(0.45, `rgba(${red},${green},${blue},${opacity * 0.7})`);
      glow.addColorStop(1, `rgba(${red},${green},${blue},0)`);
      context.fillStyle = glow;
      context.fillRect(x - reach, y - reach, reach * 2, reach * 2);
    }
  }
}
