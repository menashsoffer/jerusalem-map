// What a weather looks like: sky, light, haze, wet ground and drops. Written by Gemini for this map.
import type { Sky, Weather } from "../data/weather";

/** All from 0 to 1, except haze: how many times the haze of a clear day, 1 to 12. */
export interface WeatherLook { clouds: number; sun: number; haze: number; wet: number; drops: number; snow: number }

const PRESETS: Record<Sky, WeatherLook> = {
  clear: { clouds: 0.08, sun: 1, haze: 1, wet: 0, drops: 0, snow: 0 },
  clouds: { clouds: 0.45, sun: 0.72, haze: 1.3, wet: 0, drops: 0, snow: 0 },
  overcast: { clouds: 0.85, sun: 0.35, haze: 1.8, wet: 0, drops: 0, snow: 0 },
  fog: { clouds: 0.75, sun: 0.25, haze: 8.5, wet: 0.25, drops: 0, snow: 0 },
  drizzle: { clouds: 0.8, sun: 0.3, haze: 2.2, wet: 0.45, drops: 0.25, snow: 0 },
  rain: { clouds: 0.9, sun: 0.22, haze: 2.8, wet: 0.8, drops: 0.55, snow: 0 },
  snow: { clouds: 0.88, sun: 0.28, haze: 3.2, wet: 0.35, drops: 0, snow: 0.65 },
  storm: { clouds: 1, sun: 0.12, haze: 3.8, wet: 1, drops: 0.88, snow: 0 },
};
/** Rain never hides the houses. Only real fog and snow are thicker. */
const MOST_HAZE = 12, MOST_HAZE_IN_RAIN = 4;
/** A view of this many metres is the haze of a clear day. */
const CLEAR_VIEW_M = 6000;
const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export function lookOf(weather: Weather): WeatherLook {
  const preset = PRESETS[weather.sky], { visibilityM } = weather;
  const more = (Number.isFinite(weather.rainMm) ? Math.max(0, weather.rainMm) : 0) * 0.08;
  const share = Number.isFinite(weather.cloudShare) ? clamp01(weather.cloudShare) : preset.clouds;
  const byView = visibilityM === null || !Number.isFinite(visibilityM) ? 1 : visibilityM <= 0 ? MOST_HAZE : CLEAR_VIEW_M / visibilityM;
  return {
    clouds: clamp01(preset.clouds * 0.75 + share * 0.25),
    sun: preset.sun,
    haze: Math.min(preset.drops > 0 ? MOST_HAZE_IN_RAIN : MOST_HAZE, Math.max(1, preset.haze, byView)),
    wet: preset.wet > 0 ? clamp01(preset.wet + more * 0.5) : 0,
    drops: preset.drops > 0 ? clamp01(preset.drops + more) : 0,
    snow: preset.snow > 0 ? clamp01(preset.snow + more) : 0,
  };
}

/** Metres around the eye in which drops are drawn. */
export const BOX = { x: 50, y: 36, z: 50 } as const;
/** How many, on a computer and on a phone. */
export const AMOUNT = { high: 6000, low: 1800 } as const;

function hash01(i: number, salt: number): number {
  let h = (Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(salt | 0, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Four numbers from 0 to 1 for each drop, the same every time. */
export function dropSeeds(amount: number): Float32Array {
  const count = Math.max(0, Math.floor(amount)), seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = hash01(i >> 2, (i & 3) + 1);
  return seeds;
}

const wrap = (value: number, eye: number, span: number): number => {
  const low = eye - span * 0.5, rest = (value - low) % span;
  return low + (rest < 0 ? rest + span : rest);
};
/** Where a drop is: x east, y up, z south, in metres. It hangs in the city and does not move along with the eye. `wind`: metres per second along x and z. */
export function dropAt(
  seed: readonly [number, number, number, number], time: number,
  eye: readonly [number, number, number], wind: readonly [number, number], isSnow: boolean,
): [number, number, number] {
  const fall = isSnow ? 1 + seed[3] * 0.8 : 7.5 + seed[3] * 2.5, drift = isSnow ? 0.6 : 0.35;
  const swayX = isSnow ? Math.sin(time * 0.9 + seed[3] * 6.2831853) * 0.4 : 0;
  const swayZ = isSnow ? Math.cos(time * 0.7 + seed[3] * 6.2831853) * 0.4 : 0;
  return [
    wrap(seed[0] * BOX.x + wind[0] * drift * time + swayX, eye[0], BOX.x),
    wrap(seed[1] * BOX.y - fall * time, eye[1], BOX.y),
    wrap(seed[2] * BOX.z + wind[1] * drift * time + swayZ, eye[2], BOX.z),
  ];
}
/** The same formula for the graphics card: vec3 dropAt(vec4 seed, float time, vec3 eye, vec2 wind, float isSnow) */
export const DROP_GLSL = `vec3 dropAt(vec4 seed, float time, vec3 eye, vec2 wind, float isSnow) {
  vec3 box = vec3(${BOX.x.toFixed(1)}, ${BOX.y.toFixed(1)}, ${BOX.z.toFixed(1)});
  float fall = mix(7.5 + seed.w * 2.5, 1.0 + seed.w * 0.8, isSnow);
  float drift = mix(0.35, 0.6, isSnow);
  vec2 sway = isSnow * vec2(sin(time * 0.9 + seed.w * 6.2831853) * 0.4, cos(time * 0.7 + seed.w * 6.2831853) * 0.4);
  vec3 w = vec3(seed.x * box.x + wind.x * drift * time + sway.x, seed.y * box.y - fall * time, seed.z * box.z + wind.y * drift * time + sway.y);
  vec3 low = eye - box * 0.5;
  return low + mod(w - low, box);
}`;
