import { findContradictions, type BuildingRecord, type Finding, type Observed } from "../findings/findContradictions";
import { isWorship, type Building, type City, type StreetLine } from "./cityData";
import { randomFrom } from "./random";
import { hasShops } from "./shopping";

/** Everything here is invented. It shows how the map works and says nothing about a real home, person or business. */
export interface DemoRecord extends BuildingRecord {
  residents: Observed<number> | null;
  /** null when the number of residents is missing. */
  under6: number | null;
  over65: number | null;
  hotlineCalls: number;
  findings: readonly Finding[];
}

export interface Place { kind: "kindergarten" | "daycare"; name: string; x: number; z: number; children: number; building: number }

export interface Cleaning { hoursAgo: number; crew: number }

/** What mappers call a home. */
const HOMES = new Set(["residential", "apartments", "house", "detached", "terrace", "semidetached_house"]);
const STOREY_M = 3.2;
const USABLE_SHARE = 0.8;
const M2_PER_RESIDENT = 31, M2_CALLS = 400;

const observed = <T>(value: T, source: string, asOf: string): Observed<T> => ({ value, source: `${source} (דמה)`, asOf });

/** Slow waves over the city, so that the invented ages differ between areas and not only between buildings. */
const wave = (x: number, z: number, phase: number): number => (Math.sin(x / 310 + phase) + Math.cos(z / 270 - phase * 1.7) + 2) / 4;

function demoRecord(building: Building): DemoRecord {
  const random = randomFrom(`record ${building.id}`);
  const isHome = building.use ? HOMES.has(building.use) : !building.name;
  // A named place, or a place of worship, is recognisable, so no residents, bills or businesses are invented there: they stay missing.
  const isKnownPlace = building.name !== null || isWorship(building);
  // A named or mapped building is recognisable, so it never gets an invented contradiction.
  const mayDiffer = !building.name && building.floorsFrom === "estimate" && building.heightFrom === "estimate" && isHome && building.areaM2 > 60;
  const luck = random();
  const flaw = !mayDiffer ? "none" : luck < 0.016 ? "height" : luck < 0.036 ? "area" : luck < 0.05 ? "business" : "none";
  const { floors } = building;
  const usable = building.areaM2 * floors * USABLE_SHARE;
  const shops = hasShops(building) && isHome ? 1 + Math.floor((random() * Math.sqrt(building.areaM2)) / 6) : 0;
  const isMissing = (): boolean => random() < 0.05;
  const heightM = floors * STOREY_M + (flaw === "height" ? STOREY_M * (1.4 + random()) : (random() - 0.5) * 1.6);
  const billed = usable * (flaw === "area" ? 0.45 + random() * 0.2 : 0.93 + random() * 0.14);
  const invented = isHome ? Math.round((usable / M2_PER_RESIDENT) * (0.75 + random() * 0.5)) : 0;
  const { x, z } = building.centre;
  const record: BuildingRecord = {
    buildingId: building.id, isDemo: true, footprintM2: building.areaM2, onSlope: building.onSlope, heightDerivedFromFloors: false,
    registeredFloors: flaw === "none" && isMissing() ? null : observed(floors, "מרשם מבנים", random() < 0.12 ? "2021-05-01" : "2025-11-01"),
    measuredHeightM: flaw === "none" && isMissing() ? null : observed(Number(heightM.toFixed(1)), "מדידת גובה", "2025-06-01"),
    billedAreaM2: (flaw === "none" && isMissing()) || isKnownPlace ? null : observed(Math.round(billed), "חיובי ארנונה", "2026-12-01"),
    billedClass: isKnownPlace ? null : observed(!isHome ? "business" : shops > 0 ? "mixed" : "residential", "חיובי ארנונה", "2026-12-01"),
    activeBusinesses: isKnownPlace ? null : observed(flaw === "business" && shops === 0 ? 1 : shops, "רישוי עסקים", "2026-10-01"),
  };
  const residents = isMissing() || isKnownPlace ? null : invented;
  return {
    ...record,
    residents: residents === null ? null : observed(residents, "מרשם תושבים", "2026-09-01"),
    under6: residents === null ? null : Math.round(residents * (0.05 + 0.2 * wave(x, z, 0.4))),
    over65: residents === null ? null : Math.round(residents * (0.05 + 0.24 * wave(x, z, 2.6))),
    // By size and not by number of outlines: where houses are mapped in small parts, there are no more calls than elsewhere.
    hotlineCalls: Math.floor(random() ** 3 * (Math.min(2, usable / M2_CALLS) + building.areaM2 / 120) * (0.4 + 1.6 * wave(x, z, 4.4))),
    findings: findContradictions(record),
  };
}

export interface DemoCity {
  records: readonly DemoRecord[];
  places: readonly Place[];
  /** One entry per street line; null for lines that are not cleaned by vehicle. */
  cleaning: readonly (Cleaning | null)[];
}

function demoPlaces(buildings: readonly Building[]): Place[] {
  const places: Place[] = [];
  buildings.forEach((building, index) => {
    const random = randomFrom(`place ${building.id}`);
    if (building.name || building.areaM2 < 120 || building.areaM2 > 700 || random() > 0.022) return;
    const kind = random() < 0.45 ? "kindergarten" : "daycare";
    const number = places.filter((place) => place.kind === kind).length + 1;
    places.push({
      kind, name: `${kind === "kindergarten" ? "גן" : "משפחתון"} לדוגמה ${number}`, x: building.centre.x, z: building.centre.z,
      children: kind === "kindergarten" ? 22 + Math.floor(random() * 13) : 4 + Math.floor(random() * 2), building: index,
    });
  });
  return places;
}

const demoCleaning = (street: StreetLine, index: number): Cleaning | null => {
  if (street.kind !== "drive" || street.width < 6) return null;
  const random = randomFrom(`cleaning ${street.name ?? index}`);
  return { hoursAgo: Math.round(2 + random() ** 1.8 * 118), crew: 1 + Math.floor(random() * 6) };
};

export function createDemoCity(city: City): DemoCity {
  return {
    records: city.buildings.map(demoRecord), places: demoPlaces(city.buildings), cleaning: city.lines.map(demoCleaning),
  };
}
