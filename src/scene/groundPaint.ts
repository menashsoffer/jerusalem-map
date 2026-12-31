import type { City, GroundArea, StreetLine } from "../data/cityData";
import { randomFrom } from "../data/random";
import { terrainSize } from "./terrain";

const AREA_COLOURS: Record<GroundArea["kind"], string> = {
  green: "#75824f", play: "#9a8a5c", stone: "#b9ab90", plaza: "#cdbfa6", parking: "#8b8780", bare: "#b59c78",
};
const EARTH = "#b3a487";

function tracePath(context: CanvasRenderingContext2D, ring: Float32Array): void {
  context.beginPath();
  for (let i = 0; i < ring.length; i += 2) context.lineTo(ring[i], ring[i + 1]);
  context.closePath();
}

/** Streets as they look before their own surfaces are here, or from far away. */
const STREET_COLOURS: Record<StreetLine["kind"], string> = { drive: "#6d6b69", walk: "#c3b498", rail: "#8d8a84" };

/** Paints the ground seen from above: earth, parks, streets, squares, and soft shade where walls meet it. */
export function paintGround(city: City, context: CanvasRenderingContext2D, size: number): void {
  const { width, depth } = terrainSize(city.terrain);
  context.fillStyle = EARTH;
  context.fillRect(0, 0, size, size);
  context.save();
  context.scale(size / width, size / depth);
  context.translate(-city.terrain.minX, -city.terrain.minZ);

  const random = randomFrom("ground");
  for (let i = 0; i < 2600; i++) {
    context.fillStyle = random() > 0.5 ? "rgba(255,240,210,0.05)" : "rgba(80,70,40,0.05)";
    context.beginPath();
    context.arc(city.terrain.minX + random() * width, city.terrain.minZ + random() * depth, 6 + random() * 40, 0, Math.PI * 2);
    context.fill();
  }
  for (const area of city.areas) {
    context.fillStyle = AREA_COLOURS[area.kind];
    tracePath(context, area.ring);
    context.fill();
  }
  context.lineCap = context.lineJoin = "round";
  for (const { kind, width: wide, line } of city.lines) {
    context.strokeStyle = STREET_COLOURS[kind];
    context.lineWidth = wide;
    context.beginPath();
    for (let i = 0; i < line.length; i += 2) context.lineTo(line[i], line[i + 1]);
    context.stroke();
  }
  // Stacked soft strokes look like the shade at the foot of a wall and work in every browser.
  context.lineJoin = "round";
  for (const [lineWidth, alpha] of [[9, 0.05], [6, 0.07], [3.4, 0.1], [1.6, 0.14]]) {
    context.lineWidth = lineWidth;
    context.strokeStyle = `rgba(52,42,30,${alpha})`;
    for (const building of city.buildings) {
      tracePath(context, building.ring);
      context.stroke();
    }
  }
  context.restore();
}
