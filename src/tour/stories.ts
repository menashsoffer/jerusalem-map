import { planSurvey, suggestStops, surveyStart } from "../app/survey";
import { HEAT_CELL_M, heatLayer } from "../app/layers";
import { AREAS, distanceTo } from "../data/areas";
import type { City } from "../data/cityData";
import type { DemoCity, Place } from "../data/demoCity";
import type { HeatGrid } from "../heat/heatGrid";
import { number } from "../ui/buildingCard";
import type { Look } from "./fit";
import { cleanedAgo, type FoundItem, type HeatKind } from "../ui/panels";

export type StoryId = "collection" | "sanitation" | "education";
export interface Spot { x: number; z: number; text: string }

/** What the map shows during one step. The same layers that people can open themselves. */
export type Scene =
  | { kind: "gaps" }
  | { kind: "building"; index: number }
  | { kind: "route"; stops: ReadonlySet<number> }
  | { kind: "heat"; heat: HeatKind; withPlaces: boolean; spots: readonly Spot[]; lines: readonly Float32Array[] }
  | { kind: "cleaning"; spots: readonly Spot[]; /** Drawn in blue: the streets that the step is about. */ lines: readonly Float32Array[] }
  | { kind: "places" };

export interface Step {
  title: string;
  text: string;
  figures: readonly { label: string; value: string }[];
  scene: Scene;
  look: Look;
}
export interface Story { id: StoryId; steps: readonly Step[]; /** A question to end the story with. */ question: string }

const WHOLE: Look = { x: -60, z: 60, axis: { x: 0.31, z: 0.95 }, length: 340, width: 180 };
const AREA_M = 310;
const ROUTE_STOPS = 5;
/** A shorter street is hard to see from above. */
const MIN_STREET_M = 150;
const NAMES_APART_M = 120;
const STREETS = 3;
/** A cell counts as busy from this share of the darkest colour. */
const BUSY_SHARE = 0.5;
const OLD_CLEANING_H = 96;
const NEIGHBOURHOOD_M = 700;
/** This near to the edge of the map, what lies beyond it is unknown, so "far from a kindergarten" would mean nothing. */
const EDGE_M = 400;

const pointsOf = (line: Float32Array): { x: number; z: number }[] => Array.from({ length: line.length / 2 }, (_, i) => ({ x: line[i * 2], z: line[i * 2 + 1] }));

/** The part of the city where most of these stand together. */
function busiest(points: readonly { x: number; z: number }[]): Look {
  const near = ({ x, z }: { x: number; z: number }): number => points.filter((other) => Math.hypot(other.x - x, other.z - z) < AREA_M).length;
  const [best] = points.map(({ x, z }) => ({ x, z, count: near({ x, z }) })).sort((a, b) => b.count - a.count);
  return best ? { ...WHOLE, x: best.x, z: best.z } : WHOLE;
}

function around(points: readonly { x: number; z: number }[]): Look {
  const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
  const mx = mean(points.map(({ x }) => x)), mz = mean(points.map(({ z }) => z));
  const xx = mean(points.map(({ x }) => (x - mx) ** 2)), zz = mean(points.map(({ z }) => (z - mz) ** 2)), xz = mean(points.map(({ x, z }) => (x - mx) * (z - mz)));
  // The direction in which the points are spread the most.
  const angle = Math.atan2(2 * xz, xx - zz) / 2, axis = { x: Math.cos(angle), z: Math.sin(angle) };
  const along = points.map(({ x, z }) => x * axis.x + z * axis.z), across = points.map(({ x, z }) => z * axis.x - x * axis.z);
  const [minA, maxA, minC, maxC] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)], a = (minA + maxA) / 2, c = (minC + maxC) / 2;
  return { x: a * axis.x - c * axis.z, z: a * axis.z + c * axis.x, axis, length: (maxA - minA) / 2, width: (maxC - minC) / 2 };
}

interface Cell { x: number; z: number; value: number }

function busyCells(grid: HeatGrid, { terrain }: City): Cell[] {
  return grid.cells.flatMap(({ col, row, value }) => (value === null || value <= 0 || value < grid.max * BUSY_SHARE ? []
    : [{ x: terrain.minX + (col + 0.5) * HEAT_CELL_M, z: terrain.minZ + (row + 0.5) * HEAT_CELL_M, value }]));
}

function collectionStory(city: City, found: readonly FoundItem[]): Story | null {
  // Only where less is billed than the building seems to hold: the clearer case to show.
  const gaps = found.filter(({ finding }) => finding.rule === "area-vs-billing" && Number(finding.right.value) > Number(finding.left.value));
  const missing = ({ finding }: FoundItem): number => Number(finding.right.value) - Number(finding.left.value);
  const stops = suggestStops(city, gaps, ROUTE_STOPS);
  const [example] = gaps.filter(({ index }) => stops.has(index)).sort((a, b) => missing(b) - missing(a));
  if (!example) return null;
  const { route } = planSurvey(city, stops);
  return {
    id: "collection", question: "איך מוצאים היום מבנה כזה?",
    steps: [
      { title: "איפה החיוב לא תואם?", text: "באדום: מבנים שהשטח שלהם שונה מהשטח בארנונה.", figures: [], scene: { kind: "gaps" }, look: busiest(gaps.map(({ building }) => building.centre)) },
      {
        title: "מבנה אחד מקרוב", text: "החיוב קטן מהמבנה. אולי טעות, ואולי יש הסבר.",
        figures: [{ label: "לפי המבנה", value: `${number(Number(example.finding.right.value))} מ״ר` }, { label: "בחיוב", value: `${number(Number(example.finding.left.value))} מ״ר` }],
        scene: { kind: "building", index: example.index }, look: around(pointsOf(example.building.ring)),
      },
      {
        title: "ומשם לשטח", text: "המפה מסדרת לסוקר נסיעה אחת בין המבנים.",
        figures: [{ label: "עצירות", value: String(route.orderedStopIds.length) }, { label: "נסיעה, הערכה", value: `${number(route.driveMinutes)} דק׳` }],
        scene: { kind: "route", stops }, look: around([surveyStart(city), ...[...stops].map((index) => city.buildings[index].centre)]),
      },
    ],
  };
}

interface TiredStreet extends Spot { calls: number; hoursAgo: number; lines: Float32Array[] }

/** Streets of one neighbourhood that run through a busy cell and were cleaned long ago, the most calls first. */
function tiredStreets(city: City, demo: DemoCity, cells: readonly Cell[]): TiredStreet[] {
  const byName = new Map<string, TiredStreet & { lengthM: number }>();
  city.lines.forEach(({ name, line }, i) => {
    const entry = demo.cleaning[i];
    if (!name || !entry || entry.hoursAgo < OLD_CLEANING_H) return;
    const points = pointsOf(line), lengthM = points.slice(1).reduce((sum, point, at) => sum + Math.hypot(point.x - points[at].x, point.z - points[at].z), 0);
    // The name stands at the point of the street with the most calls around it.
    const callsAt = (x: number, z: number): number => cells.find((cell) => Math.max(Math.abs(cell.x - x), Math.abs(cell.z - z)) <= HEAT_CELL_M / 2)?.value ?? 0;
    const [{ x, z, calls }] = points.map((point) => ({ ...point, calls: callsAt(point.x, point.z) })).sort((a, b) => b.calls - a.calls);
    const street = byName.get(name) ?? { x, z, text: name, calls: 0, hoursAgo: entry.hoursAgo, lines: [], lengthM: 0 };
    if (calls > street.calls) Object.assign(street, { x, z, calls });
    street.lengthM += lengthM;
    street.lines.push(line);
    byName.set(name, street);
  });
  const streets = [...byName.values()].filter(({ calls, lengthM }) => calls > 0 && lengthM >= MIN_STREET_M).sort((a, b) => b.calls - a.calls);
  const between = (one: Spot, other: Spot): number => Math.hypot(one.x - other.x, one.z - other.z);
  // Close together, so that all of them fit in one picture and make one round of work, but not so close that their names overlap.
  for (const first of streets) {
    const group = [first];
    for (const other of streets) {
      if (group.length < STREETS && other.calls <= first.calls && between(first, other) < NEIGHBOURHOOD_M && group.every((own) => between(own, other) > NAMES_APART_M)) group.push(other);
    }
    if (group.length === STREETS) return group;
  }
  return [];
}

function sanitationStory(city: City, demo: DemoCity, isCounted: (index: number) => boolean): Story | null {
  const streets = tiredStreets(city, demo, busyCells(heatLayer(city, demo, "hotline", isCounted).grid, city));
  if (streets.length < STREETS) return null;
  const [first] = streets;
  return {
    id: "sanitation", question: "איך מחליטים היום איפה לנקות קודם?",
    steps: [
      { title: "איפה פונים למוקד?", text: "כהה יותר: יותר פניות ביחס לתושבים. אפור: מוסתר או חסר.", figures: [], scene: { kind: "heat", heat: "hotline", withPlaces: false, spots: [], lines: [] }, look: WHOLE },
      {
        title: first.text, text: "הרבה פניות סביבו, והניקיון האחרון ישן.",
        figures: [{ label: "פניות לכל 1,000 תושבים", value: number(first.calls) }, { label: "נוקה", value: cleanedAgo(first.hoursAgo) }],
        scene: { kind: "cleaning", spots: [first], lines: first.lines }, look: around(first.lines.flatMap(pointsOf)),
      },
      {
        title: "מאיפה להתחיל?", text: "שלושה רחובות עם הרבה פניות וניקיון ישן.", figures: [], scene: { kind: "cleaning", spots: streets, lines: streets.flatMap(({ lines }) => lines) },
        look: around(streets.flatMap(({ lines }) => lines).flatMap(pointsOf)),
      },
    ],
  };
}

function educationStory(city: City, demo: DemoCity, isCounted: (index: number) => boolean): Story | null {
  const { terrain } = city, maxX = terrain.minX + (terrain.cols - 1) * terrain.step, maxZ = terrain.minZ + (terrain.rows - 1) * terrain.step;
  // Two areas side by side leave corners without ground, so it takes a look in all directions.
  const isKnown = (x: number, z: number): boolean => x > terrain.minX && x < maxX && z > terrain.minZ && z < maxZ && AREAS.some(({ ground }) => distanceTo(ground, x, z) === 0);
  const isInner = ({ x, z }: Cell): boolean => Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).every((angle) => isKnown(x + Math.cos(angle) * EDGE_M, z + Math.sin(angle) * EDGE_M));
  const nearestTo = ({ x, z }: Cell): { place: Place; away: number } | undefined =>
    demo.places.map((place) => ({ place, away: Math.hypot(place.x - x, place.z - z) })).sort((a, b) => a.away - b.away)[0];
  // The most children, the farthest from a place.
  const [gap] = busyCells(heatLayer(city, demo, "under6", isCounted).grid, city).filter(isInner)
    .flatMap((cell) => { const nearest = nearestTo(cell); return nearest ? [{ ...cell, ...nearest }] : []; }).sort((a, b) => b.away * b.value - a.away * a.value);
  if (!gap) return null;
  const count = (kind: string): string => String(demo.places.filter((place) => place.kind === kind).length);
  return {
    id: "education", question: "איך מחליטים היום איפה לפתוח גן?",
    steps: [
      { title: "איפה גרים ילדים קטנים?", text: "כהה יותר: יותר ילדים עד גיל 6. אפור: מוסתר או חסר.", figures: [], scene: { kind: "heat", heat: "under6", withPlaces: false, spots: [], lines: [] }, look: WHOLE },
      {
        title: "ואיפה יש מסגרות?", text: "שלט סגול הוא גן, שלט חום הוא משפחתון.",
        figures: [{ label: "גני ילדים", value: count("kindergarten") }, { label: "משפחתונים", value: count("daycare") }], scene: { kind: "places" }, look: busiest(demo.places),
      },
      {
        title: "ביחד רואים את הפער", text: "הרבה ילדים, והמסגרת הקרובה רחוקה.",
        figures: [{ label: "ילדים עד גיל 6 כאן", value: number(gap.value) }, { label: "למסגרת הקרובה, בקו אוויר", value: `${number(Math.round(gap.away / 10) * 10)} מ׳` }],
        scene: { kind: "heat", heat: "under6", withPlaces: true, spots: [{ x: gap.x, z: gap.z, text: "כאן" }], lines: [Float32Array.of(gap.x, gap.z, gap.place.x, gap.place.z)] },
        look: around([gap, gap.place]),
      },
    ],
  };
}

/** Finds the three stories in the invented data, so that the words always match what the map shows. A story that the data does not hold is left out. */
export function findStories(city: City, demo: DemoCity, found: readonly FoundItem[], isCounted: (index: number) => boolean): Story[] {
  return [collectionStory(city, found), sanitationStory(city, demo, isCounted), educationStory(city, demo, isCounted)].filter((story) => story !== null);
}
