import { ShaderChunk } from "three";
import type { Hour } from "./moment";

export interface HazeLook {
  /** "#rrggbb", close to the horizon of the sky at that hour. */
  colour: string;
  /** Share per metre at the level of the streets. */
  density: number;
  /** Metres of height after which only 1/e of it is left. */
  falloffM: number;
}
const STREET_M = 760;
const MAX_HAZE = 0.86;
const MAX_DATA_HAZE = 0.1;
export const HAZE: Record<Hour, HazeLook> = {
  day: { colour: "#c3d8e8", density: 0.000145, falloffM: 220 },
  sunset: { colour: "#f0b98a", density: 0.000195, falloffM: 200 },
  night: { colour: "#1d2942", density: 0.00016, falloffM: 240 },
};
/**
 * How much of the haze colour covers a point: 0 is clear.
 * Levels in metres above the sea; streets lie at about 760.
 * `isData`: a data layer is on, and its colours must stay readable.
 */
export function hazeAt(
  distance: number,
  eyeLevel: number,
  pointLevel: number,
  hour: Hour,
  isData: boolean,
): number {
  const d = Math.max(0, distance);
  const { density, falloffM } = HAZE[hour];
  const base = Math.exp(-(eyeLevel - STREET_M) / falloffM);
  const x = (pointLevel - eyeLevel) / falloffM;
  const avg = Math.abs(x) < 1e-4 ? 1 - x * (0.5 - x / 6) : (1 - Math.exp(-x)) / x;
  const opticalDepth = d * density * base * avg;
  const raw = 1 - Math.exp(-Math.max(0, opticalDepth));
  return Math.min(isData ? MAX_DATA_HAZE : MAX_HAZE, raw);
}
/**
 * The same formula for the graphics card:
 * float hazeAt(float distance, float eyeLevel, float pointLevel, float hazeDensity, float hazeFalloff, float hazeMost).
 */
export const HAZE_GLSL = `float hazeAt(float distance, float eyeLevel, float pointLevel, float hazeDensity, float hazeFalloff, float hazeMost) {
  float d = max(0.0, distance);
  float base = exp(-(eyeLevel - 760.0) / hazeFalloff);
  float x = (pointLevel - eyeLevel) / hazeFalloff;
  float avg = abs(x) < 1e-4 ? (1.0 - x * (0.5 - x / 6.0)) : ((1.0 - exp(-x)) / x);
  float opticalDepth = d * hazeDensity * base * avg;
  return min(hazeMost, 1.0 - exp(-max(0.0, opticalDepth)));
}`.trim();

/**
 * Puts this haze in the place of the fog of three.js, for everything that is drawn with fog. Call before the first picture.
 * The two numbers of a `Fog` then mean something else: `near` is the density, and `far` is the falloff in metres, below 0 while a data layer is on.
 * `endM`: where the drawn world ends. Before that everything has melted into the sky.
 */
export function useHaze(endM: number): void {
  ShaderChunk.fog_pars_vertex = "#ifdef USE_FOG\nvarying float vFogDepth; varying float vFogLevel;\n#endif";
  // The height of the point above the sea, from its place before the eye.
  ShaderChunk.fog_vertex = "#ifdef USE_FOG\nvFogDepth = length(mvPosition.xyz); vFogLevel = cameraPosition.y + dot(viewMatrix[1].xyz, mvPosition.xyz);\n#endif";
  ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor; varying float vFogDepth; varying float vFogLevel; uniform float fogNear; uniform float fogFar;\n${HAZE_GLSL}\n#endif`;
  ShaderChunk.fog_fragment = `#ifdef USE_FOG\nfloat haze = hazeAt(vFogDepth, cameraPosition.y, vFogLevel, fogNear, abs(fogFar), fogFar < 0.0 ? ${MAX_DATA_HAZE} : ${MAX_HAZE});\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, mix(haze, 1.0, smoothstep(${(endM * 0.5).toFixed(1)}, ${(endM * 0.85).toFixed(1)}, vFogDepth)));\n#endif`;
}
