import { shelterFacts, type Shelter, type ShelterFile } from "../shelters/shelters";
import { el, icon } from "./dom";

export type LayerState = "off" | "loading" | "on" | "failed";
/** How many are in public/data/shelters.json. Known before the file is here; a test compares it. */
export const SHELTER_COUNT = 55;
const UNKNOWN = new Set(["לא ידוע", "לא צוין"]);

/** Sets the few real data apart from everything that is made up. */
export const realLabel = (when: string | null): HTMLElement => el("span", { className: "real-label" }, when ? `נתון אמיתי · ${when}` : "נתון אמיתי");
const WHEN = "יוני 2025";

/** The pin and the look of the card were drawn by Muse for this map: an arched doorway in a pointed shield. */
export function shelterPin(): SVGSVGElement {
  const draw = (tag: string, props: Record<string, string>): SVGElement => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(props)) node.setAttribute(name, value);
    return node;
  };
  const svg = draw("svg", { viewBox: "0 0 36 42", "aria-hidden": "true" }) as SVGSVGElement;
  svg.append(
    draw("path", { class: "shield", d: "M4 3h28v21c0 6-7 10-14 15C11 34 4 30 4 24Z" }),
    draw("path", { class: "door", d: "M11 27V15a7 7 0 0 1 14 0v12h-4.5V15.5a2.5 2.5 0 0 0-5 0V27Z" }),
    draw("path", { class: "ground", d: "M8.5 30.5h19" }));
  return svg;
}

/** The real part of the services panel. Nothing is downloaded before the press. */
export function shelterSwitch(state: LayerState, file: ShelterFile | null, toggle: () => void): HTMLElement {
  const word = { off: null, loading: "נטען", on: null, failed: "לא נטען · לנסות שוב" }[state];
  const chip = el("button", { type: "button", className: "chip", ariaPressed: String(state === "on" || state === "loading"), ariaBusy: String(state === "loading"), onclick: toggle }, `מקלטים ${SHELTER_COUNT}`, word && ` · ${word}`);
  chip.dataset.state = state;
  return el("div", { className: "real shelters" }, chip, realLabel(WHEN), state === "on" && file ? el("a", { href: file.url, target: "_blank", rel: "noopener" }, file.credit) : null);
}

export function shelterCard(shelter: Shelter, { credit, url }: ShelterFile, close: () => void): HTMLElement {
  return el("article", { className: "card shelter" },
    el("header", {}, el("div", {}, realLabel(WHEN), el("h2", {}, `מקלט ${shelter.id}`)), el("button", { className: "round", type: "button", ariaLabel: "סגירה", onclick: close }, icon("close"))),
    el("dl", { className: "bus-facts" }, ...shelterFacts(shelter).map(({ label, value }) => el("div", {}, el("dt", {}, label), el("dd", { className: UNKNOWN.has(value) ? "unknown" : "" }, value)))),
    el("div", { className: "foot" }, el("strong", {}, "לא לשעת חירום. המפה לא יודעת אם המקלט פתוח."), el("a", { href: url, target: "_blank", rel: "noopener" }, credit)));
}
