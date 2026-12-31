import { el, icon, need } from "./dom";

export interface Stick { forward: number; right: number; isRunning: boolean }

export interface WalkPad {
  show(isShown: boolean): void;
  /** Where the joystick is pushed, from -1 to 1. */
  stick(): Stick;
  /** Tells how far the person has walked, so the first hint can go away by itself. */
  walked(metres: number): void;
  exit(): void;
}

const STICK_PX = 46;
/** Pushed to the rim, the joystick runs. */
const RUN_FROM = 0.9;
const HINT_GONE_M = 6;
const SEEN_KEY = "walk-hint-seen";

/** Some places where the page is shown refuse to store anything. */
const remember = (): void => { try { localStorage.setItem(SEEN_KEY, "1"); } catch { /* The hint shows again next time. */ } };
const isRemembered = (): boolean => { try { return localStorage.getItem(SEEN_KEY) === "1"; } catch { return false; } };

/** What is on screen while walking: a joystick for fingers, a way back, and a hint. */
export function createWalkPad(isTouch: boolean, exit: () => void): WalkPad {
  let push = { x: 0, y: 0 }, pointer: number | null = null, middle = { x: 0, y: 0 };
  const knob = el("i"), stick = el("div", { className: "stick", ariaLabel: "ג׳ויסטיק להליכה" }, knob);
  const setPush = (x: number, y: number): void => {
    const length = Math.max(1, Math.hypot(x, y) / STICK_PX);
    push = { x: x / length / STICK_PX, y: y / length / STICK_PX };
    knob.style.transform = `translate(${push.x * STICK_PX}px, ${push.y * STICK_PX}px)`;
    stick.classList.toggle("running", Math.hypot(push.x, push.y) > RUN_FROM);
  };
  const follow = (event: PointerEvent): void => {
    if (event.pointerId !== pointer) return;
    setPush(event.clientX - middle.x, event.clientY - middle.y);
  };
  const letGo = (event: PointerEvent): void => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    setPush(0, 0);
  };
  stick.addEventListener("pointerdown", (event) => {
    if (pointer !== null) return;
    // Measured once: the joystick moves up when a building card opens, while the thumb stays where it is.
    const box = stick.getBoundingClientRect();
    middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    pointer = event.pointerId;
    stick.setPointerCapture(event.pointerId);
    follow(event);
  });
  stick.addEventListener("pointermove", follow);
  stick.addEventListener("pointerup", letGo);
  stick.addEventListener("pointercancel", letGo);
  stick.addEventListener("contextmenu", (event) => { event.preventDefault(); });

  const row = (picture: Node, text: string): HTMLElement => el("li", {}, picture, el("span", {}, text));
  const keys = (...names: string[]): HTMLElement => el("kbd", { dir: "ltr" }, ...names.map((name) => el("b", {}, name)));
  const rows = isTouch
    ? [row(icon("stick"), "ללכת. עד הקצה: לרוץ"), row(icon("drag"), "לגרור כדי להסתכל"), row(icon("building"), "לגעת בבניין לפרטים")]
    : [row(keys("W", "A", "S", "D"), "ללכת"), row(keys("↑", "↓", "←", "→"), "ללכת ולהסתובב"), row(keys("Shift"), "לרוץ"), row(icon("drag"), "לגרור כדי להסתכל"), row(icon("building"), "ללחוץ על בניין לפרטים"), row(keys("Esc"), "חזרה למפה")];
  const hint = el("div", { className: "walk-hint", role: "status" }, el("ul", {}, ...rows), el("button", { type: "button", className: "wide", onclick: () => closeHint() }, "הבנתי"));
  const closeHint = (): void => { hint.hidden = true; remember(); };
  let hintFrom = 0, metres = 0;
  const openHint = (): void => { hint.hidden = false; hintFrom = metres; };

  const bar = el("div", { className: "walk-bar" },
    el("button", { type: "button", className: "back", onclick: exit }, icon("overview"), "חזרה למפה"),
    el("button", { type: "button", className: "round", ariaLabel: "איך הולכים", title: "איך הולכים", onclick: () => (hint.hidden ? openHint() : closeHint()) }, icon("help")));
  const node = el("div", { id: "walk" }, hint, isTouch ? stick : null, bar);
  node.hidden = true;
  need("stage").after(node);

  return {
    exit,
    show: (isShown) => {
      node.hidden = !isShown;
      document.body.classList.toggle("walking", isShown);
      pointer = null;
      setPush(0, 0);
      metres = 0;
      if (isShown && !isRemembered()) openHint();
      else hint.hidden = true;
    },
    stick: () => ({ forward: -push.y, right: push.x, isRunning: Math.hypot(push.x, push.y) > RUN_FROM }),
    walked: (total) => {
      metres = total;
      if (!hint.hidden && total - hintFrom > HINT_GONE_M) closeHint();
    },
  };
}
