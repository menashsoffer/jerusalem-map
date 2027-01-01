import { el, icon, need } from "./dom";
import { createHint, hintRow, keys } from "./hint";
import { createJoystick, type Stick } from "./stick";

export interface WalkPad {
  show(isShown: boolean): void;
  /** Where the joystick is pushed, from -1 to 1. */
  stick(): Stick;
  /** Tells how far the person has walked, so the first hint can go away by itself. */
  walked(metres: number): void;
  exit(): void;
}

const HINT_GONE_M = 6;

/** What is on screen while walking: a joystick for fingers, a way back, and a hint. */
export function createWalkPad(isTouch: boolean, exit: () => void): WalkPad {
  const stick = createJoystick("ג׳ויסטיק להליכה");
  const hint = createHint("walk-hint-seen", HINT_GONE_M, isTouch
    ? [hintRow(icon("stick"), "ללכת. עד הקצה: לרוץ"), hintRow(icon("drag"), "לגרור כדי להסתכל"), hintRow(icon("building"), "לגעת בבניין לפרטים")]
    : [hintRow(keys("W", "A", "S", "D"), "ללכת"), hintRow(keys("↑", "↓", "←", "→"), "ללכת ולהסתובב"), hintRow(keys("Shift"), "לרוץ"), hintRow(icon("drag"), "לגרור כדי להסתכל"), hintRow(icon("building"), "ללחוץ על בניין לפרטים"), hintRow(keys("Esc"), "חזרה למפה")]);
  const bar = el("div", { className: "walk-bar" },
    el("button", { type: "button", className: "back", onclick: exit }, icon("overview"), "חזרה למפה"),
    el("button", { type: "button", className: "round", ariaLabel: "איך הולכים", title: "איך הולכים", onclick: hint.toggle }, icon("help")));
  const node = el("div", { id: "walk", className: "pad" }, hint.node, isTouch ? stick.node : null, bar);
  node.hidden = true;
  need("stage").after(node);

  return {
    exit,
    show: (isShown) => {
      node.hidden = !isShown;
      document.body.classList.toggle("walking", isShown);
      stick.letGo();
      hint.offer(isShown);
    },
    stick: stick.read,
    walked: hint.moved,
  };
}
