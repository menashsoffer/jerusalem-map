import type { City } from "../data/cityData";
import { LANDMARKS } from "../landmarks/facts";
import type { LandmarkPlan } from "../landmarks/landmarks";
import type { Label } from "./labels";
import { groundAt } from "../scene/terrain";

const lengthOf = (line: Float32Array): number => {
  let total = 0;
  for (let i = 0; i + 3 < line.length; i += 2) total += Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]);
  return total;
};

/** One label per street, on its longest piece, and one per large named building. Biggest first, so they win the space. */
export function cityNames(city: City, { places: known, replaced }: Pick<LandmarkPlan, "places" | "replaced">): Label[] {
  const streets = new Map<string, { total: number; longest: number; line: Float32Array }>();
  for (const { name, line, kind } of city.lines) {
    if (!name || kind === "rail") continue;
    const length = lengthOf(line), known = streets.get(name);
    if (!known) streets.set(name, { total: length, longest: length, line });
    else {
      known.total += length;
      if (length > known.longest) Object.assign(known, { longest: length, line });
    }
  }
  const streetLabels = [...streets].sort((a, b) => b[1].total - a[1].total).map(([text, { total, line }]): Label => {
    const middle = Math.floor(line.length / 4) * 2;
    const x = line[middle], z = line[middle + 1];
    return { text, x, y: groundAt(city.terrain, x, z) + 3, z, kind: "street", reach: total > 700 ? 1500 : total > 300 ? 800 : 380 };
  });
  const drawn = known.map(({ name, x, y, z }): Label => ({ text: LANDMARKS[name].title, x, y, z, kind: "landmark", reach: name.endsWith("Gate") ? 700 : 1300 }));
  const landmarks = city.buildings.filter((building, index) => building.name && building.areaM2 > 350 && !replaced.has(index))
    .sort((a, b) => b.areaM2 * b.height - a.areaM2 * a.height)
    .map((building): Label => ({
      text: building.name ?? "", x: building.centre.x, y: building.ground + building.height + 5, z: building.centre.z, kind: "landmark",
      reach: building.areaM2 * building.height > 30000 ? 1100 : 450,
    }));
  const seen = new Set<string>();
  const places = landmarks.filter(({ text }) => !seen.has(text) && seen.add(text));
  return [...drawn, ...streetLabels.slice(0, 12), ...places, ...streetLabels.slice(12)];
}
