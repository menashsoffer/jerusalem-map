import { createWeatherFeed, testWeather, type Weather } from "../data/weather";
import type { WeatherChip } from "../ui/weatherChip";

export interface WeatherLayer {
  /** Asks for the weather. Fails when there is none to show. */
  load(): Promise<void>;
  /** The address asks for made-up weather. */
  readonly isTest: boolean;
  show(): void;
  hide(): void;
  /** Something falls from the sky, so the map has to keep moving. */
  isFalling(): boolean;
}
interface Tools { chip: WeatherChip; fetchJson(url: string): Promise<unknown>; /** The address after "?". "weather=snow" shows made-up snow. */ search: string; /** A weather to draw, or null for none. */ onChange(weather: Weather | null): void }

/** The real weather over Jerusalem. Nothing is asked before somebody switches it on, and nothing while the page is hidden. */
export function createWeatherLayer({ chip, fetchJson, search, onChange }: Tools): WeatherLayer {
  const feed = createWeatherFeed({ fetchJson, now: Date.now }), test = testWeather(search, Date.now());
  let isOn = false, timer = 0, isLate = false, drawn: Weather | null = null;
  const draw = (): void => {
    const weather = isOn ? test ?? feed.now() : null;
    if (isOn && !weather) chip.wait(); else chip.show(weather, test ? test.at : Date.now(), test !== null);
    if (weather === drawn) return;
    drawn = weather;
    onChange(weather);
  };
  const ask = async (): Promise<void> => {
    clearTimeout(timer);
    isLate = false;
    await feed.refresh();
    draw();
    plan();
  };
  const plan = (): void => {
    clearTimeout(timer);
    if (!isOn || test) return;
    timer = window.setTimeout(() => { if (document.hidden) { isLate = true; draw(); } else void ask(); }, feed.wait());
  };
  document.addEventListener("visibilitychange", () => { if (isOn && isLate && !document.hidden) void ask(); });
  return {
    isTest: test !== null,
    load: async () => {
      if (test) return;
      await feed.refresh();
      if (!feed.now()) throw new Error("No weather");
    },
    show: () => {
      isOn = true;
      // Switched on again after a while: the old one shows until the new one is here.
      const isStale = !test && Date.now() - (feed.now()?.at ?? 0) > 20 * 60_000;
      draw();
      if (isStale) void ask(); else plan();
    },
    hide: () => {
      isOn = false;
      clearTimeout(timer);
      draw();
    },
    isFalling: () => drawn !== null && ["drizzle", "rain", "snow", "storm"].includes(drawn.sky),
  };
}
