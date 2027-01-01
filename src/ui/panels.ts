import type { Building } from "../data/cityData";
import type { DemoCity } from "../data/demoCity";
import type { Finding, RuleId } from "../findings/findContradictions";
import { CLEANING_LEVELS } from "../app/overlays";
import type { SurveyRoute } from "../routing/planSurveyRoute";
import { buildingTitle, number, RULE_NAMES } from "./buildingCard";
import { el, icon } from "./dom";

export type HeatKind = "residents" | "under6" | "over65" | "hotline";
export const HEAT_NAMES: Record<HeatKind, string> = { residents: "תושבים", under6: "גיל 0–6", over65: "גיל 65+", hotline: "מוקד 106" };
const HEAT_UNITS: Record<HeatKind, string> = {
  residents: "תושבים במשבצת", under6: "ילדים במשבצת", over65: "בני 65+ במשבצת", hotline: "פניות לכל 1,000 תושבים",
};

export interface FoundItem { index: number; building: Building; finding: Finding }

const LIST_LIMIT = 40;
const TRUTH = [
  ["מומצא", "התושבים והגילים של כל מבנה, הארנונה, העסקים, הסתירות, הפניות למוקד, הניקיון, גני הילדים והמשפחתונים."],
  ["אמיתי", "קווי המתאר של המבנים, הרחובות וכיווני הנסיעה, מעברי החציה, הצמתים המרומזרים, תחנות האוטובוס ו־49 ספסלים. מיקומי האוטובוסים אמיתיים, באיחור של כמה דקות או בהקלטה. המקלטים הציבוריים אמיתיים, נכון ליוני 2025. שכבות הגילים והעולים לפי אזור הן נתוני הלמ״ס, 2024 ו־2022."],
  ["לפי התקן, לא לפי סקר", "סימון הכביש, החצים, התמרורים וצבעי אבני השפה. הם לא מראים איפה מותר לחנות."],
  ["המחשה", "רוב הגבהים, החזיתות והגגות, החנויות והשלטים, המכוניות, הרכבת הקלה, האנשים, הנוסעים, הדלתות והעצירות בתחנה גם באוטובוסים האמיתיים, הפנסים, שאר ריהוט הרחוב ורוב העצים."],
] as const;

const chip = (text: string, isOn: boolean, onclick: () => void): HTMLElement =>
  el("button", { className: "chip", type: "button", ariaPressed: String(isOn), onclick }, text);

const heading = (text: string, note?: string): HTMLElement => el("header", {}, el("h2", {}, text), note === undefined ? null : el("p", {}, note));

export function introPanel(counts: { buildings: number; findings: number; mappedFloors: number }, startTour: () => void): HTMLElement {
  const fact = (value: number, text: string): HTMLElement => el("div", {}, el("strong", {}, number(value)), el("span", {}, text));
  return el("section", {},
    heading("לוחצים על מבנה", "ורואים מה ידוע עליו ואיפה הנתונים סותרים."),
    el("p", { className: "invented" }, "פרויקט אישי, לא אתר של עיריית ירושלים. התושבים, הארנונה והסתירות מומצאים."),
    el("div", { className: "facts-row" },
      fact(counts.buildings, "מבנים אמיתיים"), fact(counts.mappedFloors, "עם קומות אמיתיות"), fact(counts.findings, "סתירות לדוגמה")),
    // Never starts by itself: whoever doesn't care for it loses nothing.
    el("button", { className: "tour-start", type: "button", onclick: startTour }, icon("play"), "סיור הדגמה קצר"),
    el("details", { className: "truth" }, el("summary", {}, "מה אמיתי ומה המחשה"),
      ...TRUTH.map(([title, text]) => el("p", {}, el("strong", {}, title), text))));
}

export function findingsPanel(
  items: readonly FoundItem[], active: RuleId | null, notices: HTMLElement | null, actions: { filter: (rule: RuleId | null) => void; open: (index: number) => void; toRoute: () => void },
): HTMLElement {
  const shown = active ? items.filter((item) => item.finding.rule === active) : items;
  const count = (rule: RuleId): number => items.filter((item) => item.finding.rule === rule).length;
  return el("section", {},
    heading(`${number(shown.length)} סתירות`, "נתונים מומצאים. מבנה באדום הוא מבנה שיש בו סתירה."),
    el("div", { className: "chips" },
      chip("הכול", active === null, () => actions.filter(null)),
      ...(Object.keys(RULE_NAMES) as RuleId[]).map((rule) => chip(`${RULE_NAMES[rule]} ${count(rule)}`, active === rule, () => actions.filter(rule)))),
    el("button", { className: "wide", type: "button", onclick: actions.toRoute }, icon("route"), "מסלול לסוקר"),
    notices,
    el("ul", { className: "list" }, ...shown.slice(0, LIST_LIMIT).map(({ index, building, finding }) =>
      el("li", {}, el("button", { type: "button", onclick: () => actions.open(index) },
        el("strong", {}, buildingTitle(building)), el("span", {}, RULE_NAMES[finding.rule]))))),
    shown.length > LIST_LIMIT ? el("p", {}, `מוצגות ${LIST_LIMIT} הראשונות. כולן מסומנות במפה.`) : null);
}

/** `active` is null while one of the real layers is on, because only one of them colours the ground. */
export function heatPanel(active: HeatKind | null, max: number, cellM: number, hideBelow: number, missing: number, choose: (kind: HeatKind) => void, real: HTMLElement): HTMLElement {
  return el("section", {},
    // What is real comes first and stands apart from what is made up.
    heading("מפות חום"), real,
    el("p", { className: "made-up" }, "נתונים מומצאים:"),
    el("div", { className: "chips" }, ...(Object.keys(HEAT_NAMES) as HeatKind[]).map((kind) => chip(HEAT_NAMES[kind], kind === active, () => choose(kind)))),
    active && el("div", { className: "ramp" }, el("i"), el("span", {}, "מעט"), el("span", {}, `${number(max)} ומעלה ${HEAT_UNITS[active]}`)),
    active && el("p", {}, `משבצת של ${cellM} מ׳. משבצת אפורה: פחות מ־${hideBelow} אנשים או נתון חסר, ולכן היא מוסתרת. ${number(missing)} מבנים בלי נתון לא נספרו.`));
}

export function cleanedAgo(hours: number): string {
  const days = Math.floor(hours / 24);
  return days === 0 ? `לפני ${hours} שעות` : days === 1 ? "לפני יום" : `לפני ${days} ימים`;
}

export interface ServiceLayers { cleaning: boolean; kindergarten: boolean; daycare: boolean }

export function servicesPanel(layers: ServiceLayers, demo: DemoCity, toggle: (layer: keyof ServiceLayers) => void, real: HTMLElement): HTMLElement {
  const count = (kind: string): number => demo.places.filter((place) => place.kind === kind).length;
  return el("section", {},
    // What is real comes first and stands apart from what is made up.
    heading("שירותים בעיר"), real,
    el("p", { className: "made-up" }, "נתונים מומצאים. לחיצה על רחוב מראה מי ניקה ומתי."),
    el("div", { className: "chips" },
      chip("ניקיון רחובות", layers.cleaning, () => toggle("cleaning")),
      chip(`גני ילדים ${count("kindergarten")}`, layers.kindergarten, () => toggle("kindergarten")),
      chip(`משפחתונים ${count("daycare")}`, layers.daycare, () => toggle("daycare"))),
    layers.cleaning ? el("ul", { className: "legend" }, ...CLEANING_LEVELS.map((level) => {
      const swatch = el("i");
      swatch.style.background = level.colour;
      return el("li", {}, swatch, `נוקה ${level.text}`);
    })) : null);
}

export function routePanel(
  route: SurveyRoute | null, stops: ReadonlyMap<string, { index: number; building: Building }>,
  actions: { open: (index: number) => void; remove: (index: number) => void; suggest: (count: number) => void; copy: (button: HTMLButtonElement) => void },
): HTMLElement {
  const choices = el("div", { className: "chips" }, ...[5, 10, 15, 20].map((count) => chip(`${count} עצירות`, false, () => actions.suggest(count))));
  if (!route || stops.size === 0) {
    return el("section", {}, heading("מסלול לסוקרי שטח", "הסתירות מומצאות. בוחרים כמה מבנים עם סתירות לבדוק, והמפה מסדרת את הנסיעה מכיכר ספרא."), choices);
  }
  const copy = el("button", { className: "wide", type: "button" }, icon("copy"), "העתקת הרשימה");
  copy.onclick = () => actions.copy(copy);
  const rows = route.orderedStopIds.map((id) => stops.get(id)).filter((stop) => stop !== undefined);
  return el("section", {},
    heading(`${rows.length} עצירות, ${number(route.driveMinutes)} דק׳ נסיעה`, `ועוד ${number(route.visitMinutes)} דק׳ ביקורים. הערכה, בלי עומסי תנועה וחניה. הסתירות במבנים מומצאות.`),
    choices,
    route.unreachableStopIds.length > 0 ? el("p", { className: "warning" }, `${route.unreachableStopIds.length} מבנים לא נגישים ברכב ולא נכנסו למסלול.`) : null,
    el("ol", { className: "list" }, ...rows.map(({ index, building }) => el("li", {},
      el("button", { type: "button", onclick: () => actions.open(index) }, el("strong", {}, buildingTitle(building))),
      el("button", { className: "round", type: "button", ariaLabel: `הסרה: ${buildingTitle(building)}`, onclick: () => actions.remove(index) }, icon("close"))))),
    copy);
}
