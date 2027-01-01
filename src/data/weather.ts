// The weather now, over Jerusalem, from Open-Meteo. Written by Instinct for this map. The idea and the code mapping come from Living Boston,
// https://github.com/RealMithrandir/living-boston/blob/main/server/src/adapters/env/weather.ts, MIT,
// Copyright (c) 2026 Living Boston contributors. There it runs on a server; here it runs in the browser.
// Data: Open-Meteo, CC BY 4.0, https://open-meteo.com/

export type Sky = "clear" | "clouds" | "overcast" | "fog" | "drizzle" | "rain" | "snow" | "storm";
/** `at`: milliseconds since 1970. `visibilityM` is null when the source does not say. */
export interface Weather { sky: Sky; temperatureC: number; cloudShare: number; rainMm: number; windKmh: number; visibilityM: number | null; at: number }
export interface WeatherFeed {
  now(): Weather | null;
  state(): "live" | "old" | "none";
  /** Never rejects. */
  refresh(): Promise<void>;
  /** Milliseconds until the next question. */
  wait(): number;
}

const LAT = 31.783, LON = 35.217; // the map's own place, never the viewer's
const FIELDS = "temperature_2m,weather_code,cloud_cover,precipitation,wind_speed_10m,visibility";
export const SOURCE_URL = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=${FIELDS}&timeformat=unixtime`;
const MIN = 60_000, EVERY = 15 * MIN, OLD_AFTER = 60 * MIN, GONE_AFTER = 180 * MIN;
const BACKOFF = [1, 2, 4, 8, 15, 15];

const CODES: readonly (readonly [number[], Sky])[] = [
  [[0, 1], "clear"], [[2], "clouds"], [[3], "overcast"], [[45, 48], "fog"], [[51, 53, 55, 56, 57], "drizzle"],
  [[61, 63, 65, 66, 67, 80, 81, 82], "rain"], [[71, 73, 75, 77, 85, 86], "snow"], [[95, 96, 97, 99], "storm"],
];
const skyOf = (code: number): Sky | null => CODES.find(([codes]) => codes.includes(code))?.[1] ?? null;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Null for anything that is no plausible weather. */
export function readWeather(json: unknown): Weather | null {
  if (!isRecord(json) || !isRecord(json.current)) return null;
  const c = json.current;
  const temperatureC = num(c.temperature_2m), code = num(c.weather_code), at = num(c.time);
  if (temperatureC === null || code === null || at === null || Math.abs(temperatureC) > 60) return null;
  const sky = skyOf(code);
  if (sky === null) return null;
  const share = num(c.cloud_cover), rain = num(c.precipitation), wind = num(c.wind_speed_10m), sight = num(c.visibility);
  return {
    sky, temperatureC, cloudShare: share === null ? 0 : Math.min(1, Math.max(0, share / 100)),
    rainMm: rain ?? 0, windKmh: wind ?? 0, visibilityM: sight, at: at * 1000,
  };
}

export function createWeatherFeed(tools: { fetchJson(url: string): Promise<unknown>; now(): number }): WeatherFeed {
  let last: Weather | null = null, failing = 0, waiting = EVERY, running: Promise<void> | null = null;
  const age = (): number => (last === null ? Infinity : tools.now() - last.at); // from the observation, not from the asking
  return {
    now: () => (age() >= GONE_AFTER ? null : last),
    state: () => (last === null || age() >= GONE_AFTER ? "none" : age() < OLD_AFTER ? "live" : "old"),
    wait: () => waiting,
    refresh: (): Promise<void> => {
      if (running !== null) return running;
      running = (async (): Promise<void> => {
        try {
          const answer = readWeather(await tools.fetchJson(SOURCE_URL));
          if (answer === null) throw new Error("no weather in the answer");
          if (last === null || answer.at > last.at) last = answer; // an older answer does not win
          failing = 0; waiting = EVERY;
        } catch {
          waiting = BACKOFF[Math.min(failing, BACKOFF.length - 1)] * MIN; failing += 1;
        } finally { running = null; }
      })();
      return running;
    },
  };
}

/** Invented weather for trying things out: "?weather=snow", or any other Sky. Null without it. */
export function testWeather(search: string, now: number): Weather | null {
  const asked = new URLSearchParams(search.startsWith("?") ? search : `?${search}`).get("weather");
  const sky = CODES.map(([, name]) => name).find((name) => name === asked);
  if (sky === undefined) return null;
  const wet = sky === "rain" || sky === "drizzle" || sky === "storm";
  return { sky, temperatureC: sky === "snow" ? 0 : 18, cloudShare: sky === "clear" ? 0 : 0.8, rainMm: wet ? 2 : 0, windKmh: 12, visibilityM: sky === "fog" ? 400 : 20000, at: now };
}
