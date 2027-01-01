import type { Rect } from "../data/areas";
import { el } from "./dom";

/** Lines are x, z pairs in metres: x to the east, z to the south. */
export interface MiniData {
  rect: Rect;
  streets: readonly { line: ArrayLike<number>; width: number }[];
  green: readonly ArrayLike<number>[];
  walls: readonly ArrayLike<number>[];
  places: readonly { x: number; z: number }[];
}
/** heading: degrees clockwise from north. distance: from the eye to what it looks at. */
export interface MiniEye { x: number; z: number; heading: number; distance: number; isWalking: boolean }
export interface MiniMap {
  node: HTMLCanvasElement;
  /** Call again when a new part of the city arrives. */
  draw(data: MiniData): void;
  /** Call before every picture. Does nothing while the eye stands still. */
  show(eye: MiniEye): void;
}

/** Metres from the middle to the rim: in the street, and at most from the air. */
const WALK_M = 220, MOST_M = 1600;
const RING_PX = 4, CONE = 0.45, GLIDE_MS = 250;
/** The city is painted once, at this many pixels for a metre. Smaller copies serve the view from the air. */
const PX_M = 0.4, LARGEST_PX = 4096, SMALLEST_PX = 256;
const PAPER = "#f3ecdc", RING = "#fffdf8", GREEN = "#b9c99a", WALL = "#a08a63", INK = "#1d2a33", BLUE = "#1763b0";

/** How much of the city the circle shows. */
export const reachOf = ({ distance, isWalking }: Pick<MiniEye, "distance" | "isWalking">): number => (isWalking ? WALK_M : Math.min(MOST_M, Math.max(WALK_M, distance * 0.9)));

/** The place under a press in the circle, or null outside it. `side`: width of the circle in pixels; x and y from its corner. */
export function placeAt(x: number, y: number, side: number, eye: { x: number; z: number }, reachM: number): { x: number; z: number } | null {
  const middle = side / 2, inner = middle - RING_PX, dx = x - middle, dy = y - middle;
  return Math.hypot(dx, dy) > inner ? null : { x: eye.x + (dx * reachM) / inner, z: eye.z + (dy * reachM) / inner };
}

function paintCity({ rect, streets, green, walls, places }: MiniData): { canvas: HTMLCanvasElement; scale: number }[] {
  const wide = Math.max(1, rect.maxX - rect.minX), deep = Math.max(1, rect.maxZ - rect.minZ), scale = Math.min(PX_M, LARGEST_PX / wide, LARGEST_PX / deep);
  const canvas = el("canvas", { width: Math.ceil(wide * scale), height: Math.ceil(deep * scale) }), context = canvas.getContext("2d");
  if (!context) return [];
  const trace = (line: ArrayLike<number>): void => {
    context.beginPath();
    for (let i = 0; i + 1 < line.length; i += 2) context.lineTo((line[i] - rect.minX) * scale, (line[i + 1] - rect.minZ) * scale);
  };
  context.fillStyle = PAPER;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = GREEN;
  for (const ring of green) { trace(ring); context.fill(); }
  context.lineCap = context.lineJoin = "round";
  context.strokeStyle = "#ffffff";
  for (const { line, width } of streets) { context.lineWidth = Math.max(1, width * scale); trace(line); context.stroke(); }
  context.strokeStyle = WALL;
  context.lineWidth = Math.max(1.2, 3 * scale);
  for (const line of walls) { trace(line); context.stroke(); }
  context.fillStyle = INK;
  for (const { x, z } of places) { context.beginPath(); context.arc((x - rect.minX) * scale, (z - rect.minZ) * scale, Math.max(1.8, 5 * scale), 0, Math.PI * 2); context.fill(); }
  const levels = [{ canvas, scale }];
  for (let last = levels[0]; last.canvas.width > SMALLEST_PX && last.canvas.height > SMALLEST_PX; last = levels[levels.length - 1]) {
    const half = el("canvas", { width: Math.round(last.canvas.width / 2), height: Math.round(last.canvas.height / 2) });
    half.getContext("2d")?.drawImage(last.canvas, 0, 0, half.width, half.height);
    levels.push({ canvas: half, scale: last.scale / 2 });
  }
  return levels;
}

/** A small round map that shows where one stands and looks. A press on it goes there. Designed and written by Muse. */
export function createMiniMap(onPress: (place: { x: number; z: number }) => void): MiniMap {
  const node = el("canvas", { id: "mini-map", ariaLabel: "מפה קטנה: איפה עומדים ולאן מסתכלים", title: "לחיצה מעבירה לשם", role: "img" }), context = node.getContext("2d");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let levels: ReturnType<typeof paintCity> = [], rect: Rect | null = null, eye: MiniEye | null = null, reachM = WALK_M, glide = 0, shown = "";

  const render = (): void => {
    const side = node.clientWidth;
    // Hidden, or not on the page yet.
    if (!context || !eye || side === 0) return;
    const pixels = Math.round(side * Math.min(devicePixelRatio, 2)), now = [eye.x.toFixed(1), eye.z.toFixed(1), eye.heading.toFixed(1), reachM.toFixed(1), pixels].join();
    if (now === shown) return;
    shown = now;
    if (node.width !== pixels) node.width = node.height = pixels;
    const middle = side / 2, inner = middle - RING_PX;
    context.setTransform(pixels / side, 0, 0, pixels / side, 0, 0);
    context.clearRect(0, 0, side, side);
    context.save();
    context.beginPath();
    context.arc(middle, middle, inner, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = PAPER;
    context.fillRect(0, 0, side, side);
    if (rect && levels.length > 0) {
      const wanted = (inner / reachM) * (pixels / side), { canvas, scale } = levels.findLast((level) => level.scale >= wanted) ?? levels[0], to = inner / reachM / scale;
      // Only the part that is in the circle is copied.
      const left = (eye.x - rect.minX - reachM) * scale, top = (eye.z - rect.minZ - reachM) * scale, across = 2 * reachM * scale;
      const x = Math.max(0, left), y = Math.max(0, top), width = Math.min(canvas.width, left + across) - x, height = Math.min(canvas.height, top + across) - y;
      if (width > 0 && height > 0) context.drawImage(canvas, x, y, width, height, RING_PX + (x - left) * to, RING_PX + (y - top) * to, width * to, height * to);
    }
    // North stays up; the light and the arrow turn.
    const turn = (eye.heading * Math.PI) / 180;
    context.translate(middle, middle);
    context.rotate(turn);
    context.fillStyle = BLUE;
    context.globalAlpha = 0.18;
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, inner * 0.92, -Math.PI / 2 - CONE, -Math.PI / 2 + CONE);
    context.fill();
    context.globalAlpha = 1;
    context.beginPath();
    for (const [x, y] of [[0, -11], [7, 8], [0, 4], [-7, 8]]) context.lineTo(x, y);
    context.closePath();
    context.strokeStyle = RING;
    context.lineWidth = 2;
    context.lineJoin = "round";
    context.fill();
    context.stroke();
    context.restore();
    context.beginPath();
    context.arc(middle, middle, middle - RING_PX / 2, 0, Math.PI * 2);
    context.strokeStyle = RING;
    context.lineWidth = RING_PX;
    context.stroke();
    context.beginPath();
    context.arc(middle, 9, 8, 0, Math.PI * 2);
    context.fillStyle = RING;
    context.fill();
    context.fillStyle = INK;
    context.font = "700 12px Assistant, system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("צ", middle, 9.5);
  };
  let goal = WALK_M;
  const glideTo = (to: number): void => {
    cancelAnimationFrame(glide);
    const from = reachM, start = performance.now();
    const step = (now: number): void => {
      const share = calm.matches ? 1 : Math.min(1, Math.max(0, (now - start) / GLIDE_MS));
      reachM = from + (to - from) * (1 - (1 - share) ** 3);
      render();
      if (share < 1) glide = requestAnimationFrame(step);
    };
    step(start);
  };

  node.addEventListener("click", ({ clientX, clientY }) => {
    const box = node.getBoundingClientRect(), place = eye && placeAt(clientX - box.left, clientY - box.top, box.width, eye, reachM);
    if (place) onPress(place);
  });
  addEventListener("resize", render);
  return {
    node,
    draw: (data) => { rect = data.rect; levels = paintCity(data); shown = ""; render(); },
    show: (next) => {
      const isFirst = eye === null;
      eye = next;
      const reach = reachOf(next);
      if (isFirst) goal = reachM = reach;
      // From the air the distance changes in every picture, and the circle simply follows.
      else if (Math.abs(reach - goal) > goal * 0.25) { goal = reach; glideTo(reach); } else if (reach !== goal) { goal = reach; cancelAnimationFrame(glide); reachM = reach; }
      render();
    },
  };
}
