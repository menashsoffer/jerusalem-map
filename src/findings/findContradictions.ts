export type RuleId = "floors-vs-height" | "area-vs-billing" | "business-in-residential";

/** Every value keeps its source and date. null = missing, never 0. */
export interface Observed<T> { value: T; source: string; asOf: string } // asOf: YYYY-MM-DD

export interface BuildingRecord {
  buildingId: string;
  isDemo: boolean;
  footprintM2: number;
  onSlope: boolean;
  /** true when the height was derived from the floor count, so it cannot test it. */
  heightDerivedFromFloors: boolean;
  registeredFloors: Observed<number> | null;
  measuredHeightM: Observed<number> | null;
  billedAreaM2: Observed<number> | null;
  billedClass: Observed<"residential" | "business" | "mixed"> | null;
  activeBusinesses: Observed<number> | null;
}

export interface Finding {
  buildingId: string;
  rule: RuleId;
  left: Observed<number | string>;
  right: Observed<number | string>;
  gap: number | null;
  confidence: "low" | "medium" | "high";
  /** Hebrew, one short sentence: what may explain this without an error. */
  possibleExplanation: string;
  isDemo: boolean;
}

const METERS_PER_FLOOR = 3.2;
const FLOOR_TOLERANCE_M = 3.2;
const AREA_FACTOR = 0.8;
const AREA_GAP_THRESHOLD_PERCENT = 25;
const DATE_GAP_YEARS = 2;
/** Decimal arithmetic can land a hair above a limit that was met exactly, for example 12.8 - 9.6. */
const ROUNDING = 1e-9;

type Confidence = Finding["confidence"];
const LADDER: readonly Confidence[] = ["high", "medium", "low"];

function downgrade(confidence: Confidence, steps: number): Confidence {
  const index = Math.min(LADDER.indexOf(confidence) + steps, LADDER.length - 1);
  return LADDER[index] ?? "low";
}

function isPositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;
const DAYS_PER_YEAR = 365.25;

/** Years between two YYYY-MM-DD dates, or null when either is missing or malformed. */
function yearsBetween(left: string, right: string): number | null {
  if (!DATE_PATTERN.test(left) || !DATE_PATTERN.test(right)) return null;
  const a = Date.parse(`${left}T00:00:00Z`);
  const b = Date.parse(`${right}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.abs(a - b) / MS_PER_DAY / DAYS_PER_YEAR;
}

/**
 * Confidence starts high. It drops one step when the building sits on a slope
 * (floors rule only: a single measured point cannot represent a sloped site)
 * and one more step when the two values are more than two years apart.
 */
function confidenceFor(record: BuildingRecord, dates: readonly [string, string], slopeMatters: boolean): Confidence {
  const confidence = slopeMatters && record.onSlope ? downgrade("high", 1) : "high";
  const span = yearsBetween(dates[0], dates[1]);
  return span !== null && span > DATE_GAP_YEARS ? downgrade(confidence, 1) : confidence;
}

/** Floors vs measured height: 3.2 m per floor, one floor of tolerance. The gap is in metres. */
function floorsVsHeight(record: BuildingRecord): Finding | null {
  if (record.heightDerivedFromFloors) return null;
  const floors = record.registeredFloors;
  const height = record.measuredHeightM;
  if (floors === null || height === null) return null;
  if (!isPositive(floors.value) || !isPositive(height.value)) return null;

  const gap = height.value - floors.value * METERS_PER_FLOOR;
  if (Math.abs(gap) <= FLOOR_TOLERANCE_M + ROUNDING) return null;

  return {
    buildingId: record.buildingId,
    rule: "floors-vs-height",
    left: height,
    right: floors,
    gap,
    confidence: confidenceFor(record, [height.asOf, floors.asOf], true),
    possibleExplanation: record.onSlope
      ? "המבנה על מדרון, וגובה שנמדד בנקודה אחת אינו מייצג את כל המבנה."
      : "גובה שנמדד עשוי לכלול חדר גג, מתקן על הגג או הפרש גבהים בין חזיתות הרחוב.",
    isDemo: record.isDemo,
  };
}

/** Billed area vs footprint x floors x 0.8. Reported only above a 25% gap. The gap is in percent. */
function areaVsBilling(record: BuildingRecord): Finding | null {
  const billed = record.billedAreaM2;
  const floors = record.registeredFloors;
  if (billed === null || floors === null) return null;
  if (!isPositive(billed.value) || !isPositive(floors.value) || !isPositive(record.footprintM2)) return null;

  const expectedAreaM2 = record.footprintM2 * floors.value * AREA_FACTOR;
  const gapPercent = ((billed.value - expectedAreaM2) / expectedAreaM2) * 100;
  if (Math.abs(gapPercent) <= AREA_GAP_THRESHOLD_PERCENT + ROUNDING) return null;

  return {
    buildingId: record.buildingId,
    rule: "area-vs-billing",
    left: billed,
    right: { value: Math.round(expectedAreaM2), source: `קו מתאר כפול קומות: ${floors.source}`, asOf: floors.asOf },
    gap: gapPercent,
    confidence: confidenceFor(record, [billed.asOf, floors.asOf], false),
    possibleExplanation: gapPercent > 0
      ? "ייתכן שהשטח המחויב כולל מרתף, מחסן או שטחים משותפים שאינם בקו המתאר."
      : "ייתכן שחלק מהמבנה פטור, משותף או מחויב בנפרד.",
    isDemo: record.isDemo,
  };
}

/** An active business in a record still classified as residential. */
function businessInResidential(record: BuildingRecord): Finding | null {
  const businesses = record.activeBusinesses;
  const billedClass = record.billedClass;
  if (businesses === null || billedClass === null) return null;
  if (!isPositive(businesses.value) || billedClass.value !== "residential") return null;

  return {
    buildingId: record.buildingId,
    rule: "business-in-residential",
    left: businesses,
    right: billedClass,
    gap: null,
    confidence: confidenceFor(record, [businesses.asOf, billedClass.asOf], false),
    possibleExplanation: "ייתכן שהעסק רשום בכתובת הבית ופועל במקום אחר, או שהסיווג לא עודכן.",
    isDemo: record.isDemo,
  };
}

/** Missing data never creates a finding. Findings come back in rule order. */
export function findContradictions(record: BuildingRecord): readonly Finding[] {
  return [floorsVsHeight(record), areaVsBilling(record), businessInResidential(record)].filter((finding) => finding !== null);
}
