import { el, icon, need } from "./dom";
import { createHint, hintRow, keys } from "./hint";
import { createJoystick, type Stick } from "./stick";

export interface FlyPad {
  show(isShown: boolean): void;
  /** Where the joystick is pushed, from -1 to 1. */
  stick(): Stick;
  /** The button that is held now: 1 is up, -1 is down. */
  lift(): number;
  /** Metres gone up or down by a keyboard on the buttons, and by the wheel. Asking empties it. */
  takeSteps(): number;
  addSteps(metres: number): void;
  /** The height above the ground, and how far the person has flown. */
  flown(above: number, metres: number): void;
  exit(): void;
}

const HINT_GONE_M = 120;
/** One press of the button by keyboard. */
const STEP_M = 20;

/** What is on screen while flying, designed by Muse for this map: a joystick for fingers, up and down with the height between them, a landing and the way back. */
export function createFlyPad(isTouch: boolean, { exit, land, refresh }: { exit(): void; land(): void; refresh(): void }): FlyPad {
  let lift = 0, steps = 0, shown = "";
  const stick = createJoystick("ג׳ויסטיק לטיסה");
  const hint = createHint("fly-hint-seen", HINT_GONE_M, isTouch
    ? [hintRow(icon("stick"), "לטוס. עד הקצה: מהר"), hintRow(icon("height"), "לעלות ולרדת"), hintRow(icon("drag"), "לגרור כדי להסתכל"), hintRow(icon("building"), "לגעת בבניין לפרטים")]
    : [hintRow(keys("W", "A", "S", "D"), "לטוס"), hintRow(keys("E", "Q"), "לעלות ולרדת, גם בגלגלת"), hintRow(keys("Shift"), "מהר"), hintRow(icon("drag"), "לגרור כדי להסתכל"), hintRow(icon("building"), "ללחוץ על בניין לפרטים"), hintRow(keys("Esc"), "חזרה למפה")]);
  const held = (by: number, name: string, picture: "up" | "down"): HTMLElement => {
    const button = el("button", { type: "button", className: "round", ariaLabel: name, title: name }, icon(picture));
    const letGo = (): void => { if (lift === by) lift = 0; button.classList.remove("held"); };
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      lift = by;
      button.classList.add("held");
      button.setPointerCapture(event.pointerId);
      refresh();
    });
    for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(end, letGo);
    // The space bar goes up. With the focus on a pressed button it would press that one again.
    button.addEventListener("mousedown", (event) => { event.preventDefault(); });
    // A finger that stays would open the menu of the browser.
    button.addEventListener("contextmenu", (event) => { event.preventDefault(); });
    // Only from a keyboard or a screen reader: a finger has already been answered.
    button.addEventListener("click", (event) => { if (event.detail === 0) { steps += by * STEP_M; refresh(); } });
    return button;
  };
  const height = el("span", { className: "height", title: "גובה מעל הקרקע" });
  const bar = el("div", { className: "fly-bar" },
    el("div", { className: "lift", role: "group", ariaLabel: "גובה" }, held(1, "למעלה", "up"), height, held(-1, "למטה", "down")),
    el("button", { type: "button", className: "land", title: "נחיתה ברחוב הקרוב", onclick: land }, icon("land"), el("span", {}, "נחיתה")),
    el("div", { className: "ways" },
      el("button", { type: "button", className: "back", ariaLabel: "חזרה למפה", onclick: exit }, icon("overview"), el("span", {}, "חזרה למפה")),
      el("button", { type: "button", className: "round", ariaLabel: "איך טסים", title: "איך טסים", onclick: hint.toggle }, icon("help"))));
  const node = el("div", { id: "fly", className: "pad" }, hint.node, isTouch ? stick.node : null, bar);
  node.hidden = true;
  need("stage").after(node);

  return {
    exit,
    show: (isShown) => {
      node.hidden = !isShown;
      document.body.classList.toggle("flying", isShown);
      stick.letGo();
      lift = steps = 0;
      hint.offer(isShown);
    },
    stick: stick.read,
    lift: () => lift,
    takeSteps: () => { const taken = steps; steps = 0; return taken; },
    addSteps: (metres) => { steps += metres; },
    flown: (above, metres) => {
      const next = `${Math.round(above)} מ׳`;
      if (next !== shown) height.textContent = shown = next;
      hint.moved(metres);
    },
  };
}
