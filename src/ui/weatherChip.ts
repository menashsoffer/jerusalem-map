import { sunAt } from "../data/sun";
import type { Sky, Weather } from "../data/weather";
import { el } from "./dom";

const cloud = (fill: string): string => `<g fill="${fill}"><circle cx="12.5" cy="19.5" r="5"/><circle cx="18.5" cy="16.5" r="6.2"/><circle cx="23.5" cy="19.8" r="4.3"/><rect x="8.5" y="19.5" width="18" height="5" rx="2.5"/></g>`;
const sun = (x: number, y: number, radius: number, inner: number, outer: number): string => {
  const rays = Array.from({ length: 8 }, (_, step) => {
    const angle = (step * Math.PI) / 4, at = (reach: number): [string, string] => [(x + reach * Math.cos(angle)).toFixed(1), (y + reach * Math.sin(angle)).toFixed(1)];
    const [x1, y1] = at(inner), [x2, y2] = at(outer);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  });
  return `<g class="rays" stroke="#e8a33d" stroke-width="2.2" stroke-linecap="round">${rays.join("")}</g><circle class="core" cx="${x}" cy="${y}" r="${radius}" fill="#f6c453"/>`;
};
const MOON = `<path d="M21.5 18.8A8.4 8.4 0 0 1 12.4 8.3 8.4 8.4 0 1 0 21.5 18.8z" fill="#8ea3c4"/>`;
const flake = (x: number, y: number, delay: number): string => `<g transform="translate(${x} ${y})"><path class="flake" style="animation-delay:${delay}s" d="M0 -2.4V2.4M-2.1 -1.2L2.1 1.2M2.1 -1.2L-2.1 1.2" stroke="#6aa9c9" stroke-width="1.6" stroke-linecap="round" fill="none"/></g>`;
const over = (fill: string): string => `<g transform="translate(0 -3.5)"><g class="drift">${cloud(fill)}</g></g>`;
const drop = (x: number, delay: number): string => `<line class="drop" style="animation-delay:${delay}s" x1="${x}" y1="23.5" x2="${x - 1.2}" y2="27.5"/>`;

const SKIES: Record<Sky, readonly [word: string, picture: string]> = {
  clear: ["בהיר", sun(16, 16, 6, 8.6, 11.2)],
  clouds: ["מעונן חלקית", `${sun(11, 11, 4, 5.8, 7.8)}<g transform="translate(4 4.5) scale(0.9)"><g class="drift">${cloud("#8fa9ba")}</g></g>`],
  overcast: ["מעונן", `<g transform="translate(-3 -3.5) scale(0.88)">${cloud("#b3c4d0")}</g><g transform="translate(1.5 2.5)"><g class="drift">${cloud("#7d94a6")}</g></g>`],
  fog: ["ערפל", `${over("#93a9b8")}<g stroke="#7d94a6" stroke-width="2.2" stroke-linecap="round"><line class="drift" x1="9" y1="24.5" x2="23" y2="24.5"/><line class="drift" style="animation-delay:-1.5s" x1="11" y1="28" x2="25" y2="28"/></g>`],
  drizzle: ["טפטוף", `${over("#8fa9ba")}<g fill="#5b9bd5"><circle class="drop slow" cx="12" cy="24.5" r="1.3"/><circle class="drop slow" style="animation-delay:-0.9s" cx="17" cy="26" r="1.3"/><circle class="drop slow" style="animation-delay:-1.7s" cx="22" cy="24.5" r="1.3"/></g>`],
  rain: ["גשם", `${over("#7d94a6")}<g stroke="#3f7fbf" stroke-width="2.2" stroke-linecap="round">${drop(12, 0)}${drop(17, -0.5)}${drop(22, -1)}</g>`],
  snow: ["שלג", `${over("#93a9b8")}${flake(12, 25.5, 0)}${flake(17.5, 27.5, -1.1)}${flake(23, 25.5, -2.1)}`],
  storm: ["סערה", `${over("#667e8f")}<polygon class="bolt" points="17.5,20.5 13.5,26.8 16.2,26.8 14.8,31 20.2,24.6 17.4,24.6 19.2,20.5" fill="#f2b705"/>`],
};
/** What changes when the sun is down. */
const BY_NIGHT: Partial<Record<Sky, string>> = { clear: MOON, clouds: `<g transform="translate(-3 -4) scale(0.8)">${MOON}</g><g transform="translate(4 4.5) scale(0.9)"><g class="drift">${cloud("#8fa9ba")}</g></g>` };
const HOUR_MS = 3_600_000;
const ageWords = (ageMs: number): string => {
  const hours = Math.round(ageMs / HOUR_MS);
  return hours <= 1 ? "לפני שעה" : hours === 2 ? "לפני שעתיים" : `לפני ${hours} שעות`;
};

/** The picture of a sky over Jerusalem: no sun at night. */
export const pictureOf = (sky: Sky, now: number): string => (sunAt(now).height < -1 ? BY_NIGHT[sky] : undefined) ?? SKIES[sky][1];

/** What the label says. */
export function wordsOf({ sky, temperatureC, at }: Weather, now: number): { name: string; degrees: string; age: string | null } {
  // Adding 0 turns -0 into 0.
  return { name: SKIES[sky][0], degrees: `${Math.round(temperatureC) + 0}°`, age: now - at > HOUR_MS ? ageWords(now - at) : null };
}

export interface WeatherChip { node: HTMLElement; /** Null hides it. `isTest`: made up, and it says so. */ show(weather: Weather | null, now: number, isTest: boolean): void; /** Switched on, but there is nothing to show yet, or nothing fresh enough any more. */ wait(): void }

/** The weather outside in one glance. Pictures and idea by Muse for this map. The credit beside it is what the licence of the data asks for. */
export function createWeatherChip(): WeatherChip {
  const picture = el("span", { className: "picture" }), warmth = el("b"), word = el("span"), note = el("small");
  const node = el("div", { id: "weather", hidden: true }, picture, warmth, word, note);
  node.setAttribute("role", "group");
  node.ariaLabel = "מזג האוויר בירושלים";
  return {
    node,
    wait: () => {
      node.hidden = false;
      picture.replaceChildren();
      warmth.textContent = word.textContent = "";
      node.classList.remove("old");
      note.replaceChildren("ממתין לנתון");
    },
    show: (weather, now, isTest) => {
      node.hidden = weather === null;
      if (!weather) return;
      const { name, degrees, age } = wordsOf(weather, now);
      picture.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true">${pictureOf(weather.sky, now)}</svg>`;
      warmth.textContent = degrees;
      word.textContent = name;
      node.classList.toggle("old", age !== null);
      const source = isTest ? "בדיקה" : el("a", { href: "https://open-meteo.com/", target: "_blank", rel: "noopener" }, "Open-Meteo");
      note.replaceChildren(...(age ? [`${age} · `, source] : [source]));
    },
  };
}
