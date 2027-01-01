import type { State } from "../app/parts";
import type { HourChoice } from "../scene/moment";
import { el, icon, type IconName } from "./dom";

export type PartId = "people" | "traffic" | "riders" | "buses" | "street" | "weather";
export const PARTS: readonly (readonly [id: PartId, name: string, icon: IconName])[] = [
  ["people", "אנשים", "crowd"], ["traffic", "תנועה", "car"], ["riders", "נוסעים", "rider"], ["buses", "אוטובוסים בשידור חי", "bus"], ["street", "עצים ורחוב", "tree"], ["weather", "מזג אוויר עכשיו", "weather"],
];
const WORDS: Record<State, string> = { off: "כבוי", loading: "נטען", on: "דולק", failed: "לא נטען, לנסות שוב" };
/** "now" is the real light over Jerusalem. */
export const HOURS: readonly (readonly [hour: HourChoice, name: string])[] = [["now", "עכשיו"], ["day", "יום"], ["sunset", "שקיעה"], ["night", "לילה"]];
/** As long as the closing movement in styles.css. */
const CLOSE_MS = 190;

export interface SettingsMenu {
  gear: HTMLElement;
  menu: HTMLElement;
  /** Draws what is really on. A press alone changes nothing in the menu. */
  show(stateOf: (id: PartId) => State, hour: HourChoice): void;
  close(): void;
}

interface Tools { /** Goes below everything else. */ foot: HTMLElement | null; onPart(id: PartId, isOn: boolean): void; onAll(isOn: boolean): void; onHour(hour: HourChoice): void }

const isOnish = (state: State): boolean => state === "on" || state === "loading";

/** The gear and its menu, designed and written by Muse for this map: a switch for every part, all at once, and the hour. */
export function createSettingsMenu({ foot, onPart, onAll, onHour }: Tools): SettingsMenu {
  const states = new Map<PartId, State>(PARTS.map(([id]) => [id, "off"]));
  const isAllOn = (): boolean => PARTS.every(([id]) => isOnish(states.get(id) ?? "off"));
  const gear = el("button", { type: "button", className: "round gear", ariaLabel: "הגדרות", title: "הגדרות", ariaExpanded: "false", ariaHasPopup: "dialog" }, icon("gear"));
  const allText = new Text(), all = el("button", { type: "button", className: "all", onclick: () => onAll(!isAllOn()) }, icon("power"), el("span", {}, allText));
  const rows = PARTS.map(([id, name, picture]) => {
    const row = el("button", { type: "button", role: "switch", className: "row", onclick: () => onPart(id, !isOnish(states.get(id) ?? "off")) },
      el("span", { className: "picture" }, icon(picture)), el("span", { className: "name" }, name, el("small", {}, "לנסות שוב")), el("span", { className: "pill" }, el("i", {}, el("b"))));
    return { id, name, row };
  });
  const hours = HOURS.map(([hour, name]) => ({ hour, button: el("button", { type: "button", onclick: () => onHour(hour) }, name) }));
  const hourBar = el("div", { className: "hours", role: "group", ariaLabel: "שעה" }, ...hours.map(({ button }) => button));
  const menu = el("section", { id: "settings", role: "dialog", ariaLabel: "הגדרות", hidden: true }, all, el("div", {}, ...rows.map(({ row }) => row)), hourBar, foot);
  let closing = 0;

  const open = (): void => {
    clearTimeout(closing);
    menu.hidden = false;
    gear.ariaExpanded = "true";
    // The closed look has to be drawn once, or there is nothing to move from.
    void menu.offsetHeight;
    menu.classList.add("open");
    all.focus({ preventScroll: true });
  };
  const close = (): void => {
    if (!menu.classList.contains("open")) return;
    if (menu.contains(document.activeElement)) gear.focus({ preventScroll: true });
    gear.ariaExpanded = "false";
    menu.classList.remove("open");
    closing = window.setTimeout(() => { menu.hidden = true; }, CLOSE_MS);
  };
  gear.onclick = () => (menu.classList.contains("open") ? close() : open());
  // First in line, and alone: the same key also ends the walk and the tour.
  addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !menu.classList.contains("open")) return;
    event.stopImmediatePropagation();
    close();
  }, true);
  // On the way down, because the map keeps the click for itself.
  document.addEventListener("pointerdown", ({ target }) => { if (target instanceof Node && !menu.contains(target) && !gear.contains(target)) close(); });

  return {
    gear, menu, close,
    show: (stateOf, hour) => {
      for (const { id, name, row } of rows) {
        const state = stateOf(id);
        states.set(id, state);
        row.dataset.state = state;
        row.ariaChecked = String(isOnish(state));
        row.ariaLabel = `${name}, ${WORDS[state]}`;
      }
      allText.data = isAllOn() ? "לכבות הכול" : "להדליק הכול";
      for (const { hour: own, button } of hours) button.ariaPressed = String(own === hour);
    },
  };
}
