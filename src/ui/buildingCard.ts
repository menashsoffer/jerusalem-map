import type { Building } from "../data/cityData";
import type { DemoRecord } from "../data/demoCity";
import type { Finding, Observed, RuleId } from "../findings/findContradictions";
import type { LandmarkFacts } from "../landmarks/facts";
import { el, icon, type IconName } from "./dom";

const SMALL_GROUP = 10;
const STOREY_M = 3.2;
/** Stands above every made-up value of a building, so that a stranger, or a picture of the card alone, cannot take it for a real record. */
const INVENTED = "נתונים מומצאים להדגמה, לא רישום אמיתי של המבנה";

export const RULE_NAMES: Record<RuleId, string> = {
  "floors-vs-height": "קומות מול גובה",
  "area-vs-billing": "שטח מול חיוב",
  "business-in-residential": "עסק בנכס מגורים",
};
const CONFIDENCE_NAMES: Record<Finding["confidence"], string> = { low: "ביטחון נמוך", medium: "ביטחון בינוני", high: "ביטחון גבוה" };

export const number = (value: number): string => Math.round(value).toLocaleString("he-IL");
const monthOf = (date: string): string => `${date.slice(5, 7)}/${date.slice(0, 4)}`;

export function buildingTitle(building: Building): string {
  if (building.name) return building.name;
  return building.street ? `מבנה ליד ${building.street}` : "מבנה ללא כתובת קרובה";
}

function figure(name: IconName, label: string, value: string | null, note: string): HTMLElement {
  return el("div", { className: value === null ? "figure missing" : "figure" },
    icon(name), el("span", { className: "figure-label" }, label),
    el("strong", {}, value ?? "חסר"), el("small", {}, value === null ? "לא התקבל נתון" : note));
}

const demoNote = (entry: Observed<unknown> | null): string => (entry ? `דמה · ${monthOf(entry.asOf)}` : "");

function side(label: string, value: string, entry: Observed<unknown>): HTMLElement {
  return el("div", {}, el("span", {}, label), el("strong", {}, value), el("small", {}, `${entry.source} · ${monthOf(entry.asOf)}`));
}

function sides({ rule, left, right }: Finding): readonly [HTMLElement, HTMLElement] {
  if (rule === "floors-vs-height") {
    const metres = Number(left.value);
    return [side("רשום", `${right.value} קומות`, right), side("נמדד", `${metres} מ׳, כ־${Math.round(metres / STOREY_M)} קומות`, left)];
  }
  if (rule === "area-vs-billing") {
    return [side("לפי המבנה", `${number(Number(right.value))} מ״ר`, right), side("בחיוב", `${number(Number(left.value))} מ״ר`, left)];
  }
  return [side("סיווג", "מגורים", right), side("בפועל", left.value === 1 ? "עסק פעיל אחד" : `${left.value} עסקים פעילים`, left)];
}

function findingBox(finding: Finding): HTMLElement {
  return el("section", { className: "finding" },
    el("h3", {}, icon("alert"), RULE_NAMES[finding.rule], el("span", { className: "confidence" }, CONFIDENCE_NAMES[finding.confidence])),
    el("div", { className: "sides" }, ...sides(finding)),
    el("p", {}, finding.possibleExplanation));
}

function residentsText(record: DemoRecord): string | null {
  const count = record.residents?.value;
  if (count === undefined) return null;
  // A handful of people in one building could be recognised, so the exact number stays hidden.
  return count > 0 && count < SMALL_GROUP ? `פחות מ־${SMALL_GROUP}` : number(count);
}

/** Public facts about a real place, each with its source. */
function landmarkFacts({ facts, estimated }: LandmarkFacts): HTMLElement {
  return el("section", { className: "landmark-facts" },
    el("h3", {}, "עובדות ציבוריות"),
    el("dl", {}, ...facts.map(({ label, value, source }) => el("div", {}, el("dt", {}, label), el("dd", {}, value, el("small", {}, source))))),
    el("p", {}, estimated));
}

const cardHeader = (title: string, close: () => void): HTMLElement => el("header", {},
  el("h2", {}, title), el("button", { className: "round", type: "button", ariaLabel: "סגירה", onclick: close }, icon("close")));

export const landmarkCard = (landmark: LandmarkFacts, close: () => void): HTMLElement =>
  el("article", { className: "card" }, cardHeader(landmark.title, close), landmarkFacts(landmark));

export interface CardActions { /** Set when a landmark stands in for the building. */ landmark: LandmarkFacts | null; /** What the city runs in this building. */ service: string | null; isOnRoute: boolean; toggleRoute: () => void; /** Sends this view to somebody. */ share: HTMLElement | null; close: () => void }

export function buildingCard(building: Building, record: DemoRecord, actions: CardActions): HTMLElement {
  const isMapped = building.floorsFrom === "mapped";
  const floors = isMapped ? String(building.floors) : record.registeredFloors ? String(record.registeredFloors.value) : null;
  const height = `${number(building.height)} מ׳ · ${building.heightFrom === "mapped" ? "לפי OpenStreetMap" : "הערכה להמחשה"}`;
  const area = record.billedAreaM2 ? `${number(record.billedAreaM2.value)} מ״ר` : null;
  return el("article", { className: "card" },
    cardHeader(actions.landmark?.title ?? buildingTitle(building), actions.close),
    actions.landmark ? landmarkFacts(actions.landmark) : null,
    el("p", { className: "invented" }, INVENTED),
    actions.service ? el("p", { className: "service" }, actions.service) : null,
    ...record.findings.map(findingBox),
    el("div", { className: "figures" },
      figure("floors", "קומות", floors, isMapped ? "אמיתי · OpenStreetMap" : demoNote(record.registeredFloors)),
      figure("people", "תושבים", residentsText(record), demoNote(record.residents)),
      figure("area", "שטח בארנונה", area, demoNote(record.billedAreaM2)),
      figure("shop", "עסקים", record.activeBusinesses ? String(record.activeBusinesses.value) : null, demoNote(record.activeBusinesses))),
    el("p", { className: "facts" }, `שטח קו המתאר: ${number(building.areaM2)} מ״ר · ${building.outlineByMachine ? "זיהוי אוטומטי, Microsoft" : "OpenStreetMap"}`, ...(actions.landmark ? [] : [el("br"), `גובה במפה: ${height}`])),
    el("button", { className: actions.isOnRoute ? "wide on" : "wide", type: "button", onclick: actions.toggleRoute },
      icon(actions.isOnRoute ? "check" : "plus"), actions.isOnRoute ? "במסלול הסוקרים" : "הוספה למסלול הסוקרים"), actions.share);
}
