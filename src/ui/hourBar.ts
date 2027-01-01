import type { SunHours } from "../scene/moment";
import { el } from "./dom";

const DAY = 24;
const SKY = { night: "#14263c", dawn: "#e8875a", morning: "#f6c177", pale: "#9fd7f2", day: "#6fb9e8" } as const;
const clamp = (hour: number): number => Math.min(DAY, Math.max(0, hour));
/** 24 is the next midnight, and is written like the first one. */
export const written = (hour: number): string => {
  const minutes = Math.round((hour % DAY) * 60) % (DAY * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};
/** The middle of the handle runs from 15px to 15px before the end, as the browser's own does, so a mark and the handle meet at the same hour. */
const placeAt = (node: HTMLElement, hour: number): void => { node.style.left = `calc(15px + (100% - 30px) * ${clamp(hour) / DAY})`; };
const skyOf = ({ rise, set }: SunHours): string => {
  const at = (colour: keyof typeof SKY, hour: number): string => `${SKY[colour]} ${((clamp(hour) / DAY) * 100).toFixed(2)}%`;
  return `linear-gradient(90deg, ${[
    at("night", rise - 1.2), at("dawn", rise - 0.3), at("morning", rise + 0.35), at("pale", rise + 1.4), at("day", (rise + set) / 2),
    at("pale", set - 1.4), at("morning", set - 0.35), at("dawn", set + 0.3), at("night", set + 1.2),
  ].join(", ")})`;
};
const SVG = "http://www.w3.org/2000/svg";
function picture(name: string, size: number, draw: readonly (readonly [tag: string, props: Readonly<Record<string, string>>])[]): SVGElement {
  const svg = document.createElementNS(SVG, "svg");
  for (const [key, value] of Object.entries({ class: name, width: String(size), height: String(size), viewBox: "0 0 24 24" })) svg.setAttribute(key, value);
  for (const [tag, props] of draw) {
    const node = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(props)) node.setAttribute(key, value);
    svg.append(node);
  }
  return svg;
}

export interface HourBar {
  node: HTMLElement;
  /** `isNow`: the real light of this moment. `hour`: where the handle stands. */
  show(isNow: boolean, hour: number, sun: SunHours): void;
}

/** One bar for the whole day, painted like its sky. Designed and written by Muse for this map. Midnight is on the left, also on a Hebrew page. */
export function createHourBar(onHour: (hour: number | "now") => void): HourBar {
  const clock = el("div", { className: "clock", ariaHidden: "true" }), now = el("button", { type: "button", className: "now", onclick: () => onHour("now") }, "עכשיו");
  const range = el("input", { type: "range", min: "0", max: String(DAY), step: "0.25", ariaLabel: "שעת האור" });
  const track = el("div", { className: "track" }), marks = ["rise", "set"].map((name) => el("i", { className: name })), handle = el("div", { className: "handle" });
  handle.append(
    picture("sun", 20, [["circle", { cx: "12", cy: "12", r: "4" }], ["path", { d: "M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" }]]),
    picture("moon", 18, [["path", { d: "M20.6 14.2A8.8 8.8 0 1 1 9.8 3.4a7.2 7.2 0 1 0 10.8 10.8z" }]]));
  const node = el("div", { className: "hour-bar", role: "group", ariaLabel: "שעת האור" },
    el("div", { className: "top" }, clock, now), el("div", { className: "slider" }, track, range, ...marks, handle));
  let sun: SunHours = { clock: 12, rise: Number.NaN, set: Number.NaN };
  const draw = (isNow: boolean, hour: number): void => {
    clock.textContent = written(hour);
    now.ariaPressed = String(isNow);
    range.ariaValueText = (isNow ? "עכשיו, " : "") + written(hour);
    placeAt(handle, hour);
    node.classList.toggle("day", hour >= sun.rise && hour <= sun.set);
  };
  // Drawn at once, and the map follows.
  range.oninput = () => { const hour = Number(range.value); draw(false, hour); onHour(hour); };
  return {
    node,
    show: (isNow, hour, next) => {
      if (next.rise !== sun.rise || next.set !== sun.set) {
        track.style.background = skyOf(next);
        [next.rise, next.set].forEach((at, i) => { placeAt(marks[i], at); marks[i].title = `${i === 0 ? "זריחה" : "שקיעה"} ${written(at)}`; });
      }
      sun = next;
      // The browser moves its own, hidden handle to the nearest quarter. What is written and drawn is the minute itself.
      range.value = String(clamp(hour));
      draw(isNow, hour);
    },
  };
}
