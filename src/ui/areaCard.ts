import { STEPS, type Area, type AreaLayer, type AreaSet } from "../areas/areas";
import { number } from "./buildingCard";
import { el, icon } from "./dom";
import { realLabel, type LayerState } from "./shelterCard";

/** The colours, the legend and the card were designed by Muse for this map. Light to dark, green and purple, so that the two layers differ for everyone. */
export const AREA_LOOK: Readonly<Record<AreaLayer, { name: string; title: string; year: string; steps: readonly string[] }>> = {
  ages: { name: "גילים", title: "ילדים עד גיל 14, מתוך התושבים", year: "2024", steps: ["#e5f5e0", "#a1d99b", "#41ab5d", "#238b45", "#00441b"] },
  immigrants: { name: "עולים", title: "עלו מאז 2002, מתוך היהודים והאחרים", year: "2022", steps: ["#efedf5", "#bcbddc", "#807dba", "#6a51a3", "#3f007d"] },
};
export const NO_NUMBER = "#c9c9c9";
const AGE_GROUPS = ["0–4", "5–9", "10–14", "15–19", "20–64", "65+"];
const BAR_PX = 92;
const MISSING = "הלמ״ס לא פרסמה";

/** Numbers only, so that a range or a percent sign does not turn around inside Hebrew. */
const figure = (text: string): HTMLElement => el("bdi", { dir: "ltr" }, text);
const percent = (value: number): string => `${value.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
const credits = (set: AreaSet): HTMLElement[] => set.credits.flatMap(({ text, url, licenceUrl }) => [
  el("a", { href: url, target: "_blank", rel: "noopener" }, text), ...(licenceUrl ? [el("a", { href: licenceUrl, target: "_blank", rel: "noopener" }, "רישיון השימוש של הלמ״ס")] : [])]);

function legend(layer: AreaLayer): HTMLElement {
  const edges = STEPS[layer], { title, steps } = AREA_LOOK[layer];
  const cell = (colour: string, label: Node | string): HTMLElement => {
    const swatch = el("i");
    swatch.style.background = colour;
    return el("li", {}, swatch, label);
  };
  return el("div", { className: "area-legend" }, el("strong", {}, title),
    el("ul", {}, ...steps.map((colour, at) => cell(colour,
      at === 0 ? el("span", {}, "עד ", figure(`${edges[0]}%`)) : figure(at === steps.length - 1 ? `${edges[at - 1]}%+` : `${edges[at - 1]}–${edges[at]}%`))),
      cell(NO_NUMBER, "אין נתון")));
}

/** The real part of the heat panel: two switches, one of them at most is on. Nothing is downloaded before the press. */
export function areaSwitch(chosen: AreaLayer | null, state: LayerState, set: AreaSet | null, press: (layer: AreaLayer) => void): HTMLElement {
  const chips = (Object.keys(AREA_LOOK) as AreaLayer[]).map((layer) => {
    const own = layer === chosen ? state : "off", word = { off: null, loading: "נטען", on: null, failed: "לא נטען · לנסות שוב" }[own];
    const chip = el("button", { type: "button", className: "chip", ariaPressed: String(own === "on" || own === "loading"), ariaBusy: String(own === "loading"), onclick: () => press(layer) }, AREA_LOOK[layer].name, word && ` · ${word}`);
    chip.dataset.state = own;
    chip.dataset.layer = layer;
    return chip;
  });
  return el("div", { className: "real areas" }, ...chips, realLabel(set && set.asOf),
    ...(set ? [legend(set.layer), el("p", {}, "לוחצים על אזור במפה."), ...credits(set)] : []));
}

const fact = (value: Node | string, label: string): HTMLElement => el("div", {}, el("strong", {}, value), el("span", {}, label));
const share = (value: number | null, label: string): HTMLElement => (value === null ? el("div", { className: "missing" }, el("strong", {}, MISSING), el("span", {}, label)) : fact(figure(percent(value)), label));

function bars(ages: readonly number[]): HTMLElement {
  const most = Math.max(...ages, 1);
  return el("dl", { className: "age-bars" }, ...ages.map((people, at) => {
    const bar = el("i");
    bar.style.height = `${((people / most) * BAR_PX).toFixed(1)}px`;
    return el("div", {}, el("dt", {}, figure(AGE_GROUPS[at])), el("dd", {}, figure(number(people)), bar));
  }));
}

/** An area as a whole, also when only a part of it lies inside the map. Never says anything about one building. */
export function areaCard(area: Area, set: AreaSet, close: () => void): HTMLElement {
  const facts = set.layer === "ages"
    ? [area.residents === null ? el("div", { className: "missing" }, el("strong", {}, MISSING), el("span", {}, "תושבים")) : fact(figure(number(area.residents)), "תושבים באזור כולו"), share(area.childrenPct, "ילדים עד גיל 14")]
    : [share(area.since2002Pct, "עלו מאז 2002"), share(area.bornAbroadPct, "נולדו בחו״ל")];
  const isEmpty = set.layer === "immigrants" && area.since2002Pct === null && area.bornAbroadPct === null;
  return el("article", { className: "card area" },
    el("header", {}, el("div", {}, realLabel(set.asOf), el("h2", {}, area.name)), el("button", { className: "round", type: "button", ariaLabel: "סגירה", onclick: close }, icon("close"))),
    isEmpty ? el("p", { className: "missing" }, `${MISSING} נתון על עולים באזור הזה.`) : el("div", { className: "area-facts" }, ...facts),
    set.layer === "immigrants" && !isEmpty ? el("p", {}, "מתוך היהודים והאחרים באזור.") : null,
    set.layer === "ages" && area.ages ? bars(area.ages) : null,
    area.others.length > 0 && !isEmpty ? el("p", {}, "המספר כולל גם אזורים סמוכים.") : null,
    area.isNamedByStreets ? el("p", {}, "אין שם שכונה ברשימה, ולכן השם הוא שני רחובות.") : null,
    el("div", { className: "foot" }, ...credits(set)));
}
