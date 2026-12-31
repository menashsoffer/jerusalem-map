import type { City, RoadPiece } from "../data/cityData";
import { planSurveyRoute, type SurveyRoute } from "../routing/planSurveyRoute";
import type { FoundItem } from "../ui/panels";

const VISIT_MINUTES = 15;
/** Extra candidates, because some buildings are far from any street a car may use. */
const SPARE_STOPS = 6;

export interface Survey { route: SurveyRoute; lines: readonly Float32Array[] }

/** City hall, Safra Square. Falls back to the middle of the map if the name changes in a later data release. */
export function surveyStart(city: City): { x: number; z: number } {
  return city.buildings.find((building) => building.name?.includes("עיריית ירושלים"))?.centre ?? { x: 0, z: 0 };
}

export function planSurvey(city: City, chosen: ReadonlySet<number>): Survey {
  const graph = { nodes: city.roadNodes, edges: city.roads };
  const stops = [...chosen].map((index) => ({ id: String(index), ...city.buildings[index].centre, visitMinutes: VISIT_MINUTES }));
  const route = planSurveyRoute(graph, surveyStart(city), stops);
  const pieces = new Map<string, RoadPiece>();
  const keepFastest = (key: string, road: RoadPiece): void => {
    const other = pieces.get(key);
    if (!other || road.lengthM / road.speedKmh < other.lengthM / other.speedKmh) pieces.set(key, road);
  };
  for (const road of city.roads) {
    keepFastest(`${road.from}>${road.to}`, road);
    if (!road.oneWay) keepFastest(`${road.to}>${road.from}`, road);
  }
  const lines = route.pathNodeIds.slice(1).map((to, i) => pieces.get(`${route.pathNodeIds[i]}>${to}`)?.line).filter((line) => line !== undefined);
  return { route, lines };
}

/** The most certain contradictions, starting from those closest to city hall. */
export function suggestStops(city: City, found: readonly FoundItem[], count: number): Set<number> {
  const start = surveyStart(city);
  const away = (item: FoundItem): number => Math.hypot(item.building.centre.x - start.x, item.building.centre.z - start.z);
  const certain = found.filter((item) => item.finding.confidence === "high").sort((a, b) => away(a) - away(b));
  const candidates = [...new Set(certain.map((item) => item.index))].slice(0, count + SPARE_STOPS);
  const cutOff = new Set(planSurvey(city, new Set(candidates)).route.unreachableStopIds);
  return new Set(candidates.filter((index) => !cutOff.has(String(index))).slice(0, count));
}
