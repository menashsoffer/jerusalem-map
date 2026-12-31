import type { MeshStandardMaterial } from "three";
import { isWorship, type Building } from "../data/cityData";
import { randomFrom } from "../data/random";

export type Rgb = readonly [number, number, number];
type Tone = keyof typeof TONES;

/** Shades of Jerusalem stone, multiplied over the painted wall. */
const TONES = {
  cream: [1.05, 1.03, 0.98], honey: [1.05, 0.93, 0.74], rose: [1.06, 0.89, 0.79], grey: [0.84, 0.85, 0.85], weathered: [0.78, 0.72, 0.62], white: [1.12, 1.13, 1.12],
} as const satisfies Record<string, Rgb>;

interface Quarter { /** Middle and radius, in metres of the map. */ x: number; z: number; reach: number; fronts: readonly number[]; tones: readonly Tone[] }

/** Numbers of FRONTS in facadePaint.ts. */
const [SASH, IRON_BALCONIES, WIDE, TALL, ARCHED, SHUTTERED, OFFICE] = [0, 1, 2, 3, 4, 5, 6];

/** The character of each part of the city centre: an impression for looks, not a survey of its buildings. The first that holds a building counts. */
const QUARTERS: readonly Quarter[] = [
  // Nahalat Shiva
  { x: 262, z: 245, reach: 115, fronts: [ARCHED, SHUTTERED, ARCHED], tones: ["honey", "weathered", "rose"] },
  // Musrara
  { x: 950, z: 110, reach: 190, fronts: [ARCHED, SHUTTERED, IRON_BALCONIES], tones: ["honey", "rose", "cream"] },
  // The Old City, in two circles
  { x: 1050, z: 620, reach: 430, fronts: [ARCHED, ARCHED, SHUTTERED, SASH], tones: ["weathered", "grey", "honey"] },
  { x: 1400, z: 560, reach: 560, fronts: [ARCHED, ARCHED, SHUTTERED, SASH], tones: ["weathered", "grey", "honey", "honey"] },
  // Mea Shearim and Beit Israel
  { x: 590, z: -520, reach: 330, fronts: [SHUTTERED, SASH, IRON_BALCONIES, ARCHED], tones: ["weathered", "weathered", "grey", "honey"] },
  // Street of the Prophets, Ethiopia Street and the Russian Compound
  { x: 420, z: -110, reach: 230, fronts: [ARCHED, SHUTTERED, SASH], tones: ["rose", "honey", "honey", "cream"] },
  // Nahlaot and the market
  { x: -520, z: -20, reach: 300, fronts: [SHUTTERED, ARCHED, SASH, IRON_BALCONIES], tones: ["weathered", "honey", "grey", "rose"] },
  // Rehavia
  { x: -300, z: 880, reach: 430, fronts: [IRON_BALCONIES, WIDE, TALL, SHUTTERED], tones: ["cream", "white", "cream", "honey"] },
  // The triangle of Jaffa, King George and Ben Yehuda
  { x: 60, z: 130, reach: 380, fronts: [SASH, IRON_BALCONIES, TALL, ARCHED, SHUTTERED, WIDE], tones: ["cream", "honey", "rose", "grey", "cream"] },
];
const ELSEWHERE: Pick<Quarter, "fronts" | "tones"> = { fronts: [IRON_BALCONIES, WIDE, TALL, SASH], tones: ["cream", "white", "cream", "honey", "grey"] };
/** Taller houses are modern, whatever stands around them. */
const MODERN_FROM_M = 26;
/** Smaller old houses keep small windows. */
const LARGE_M2 = 1100;

const quarterOf = ({ centre }: Building): Pick<Quarter, "fronts" | "tones"> => QUARTERS.find(({ x, z, reach }) => Math.hypot(centre.x - x, centre.z - z) < reach) ?? ELSEWHERE;

/** Which of the painted fronts a building has. */
export function wallKind(building: Building): number {
  const random = randomFrom(`wall ${building.id}`), { fronts } = quarterOf(building);
  if (isWorship(building)) return ARCHED;
  if (building.height > MODERN_FROM_M) return random() < 0.55 ? OFFICE : WIDE;
  if (building.areaM2 > LARGE_M2 && building.floors > 3 && random() < 0.3) return OFFICE;
  return fronts[Math.floor(random() * fronts.length)];
}

/** Each building keeps one steady shade of its quarter. */
export function stoneColour(building: Building): Rgb {
  const random = randomFrom(`stone ${building.id}`), { tones } = quarterOf(building);
  const tone = TONES[building.height > MODERN_FROM_M ? (random() < 0.6 ? "white" : "cream") : tones[Math.floor(random() * tones.length)]], light = 0.9 + random() * 0.16;
  return [tone[0] * light, tone[1] * light * (0.985 + random() * 0.03), tone[2] * light * (0.96 + random() * 0.08)];
}

/** Rain, dust and sun on a wall: wide patches, streaks that run down, and a darker foot. Call after `surroundings.apply`. */
export function weather(material: MeshStandardMaterial): void {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        float stainAt(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          vec4 n = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.55);
          return mix(mix(n.x, n.y, f.x), mix(n.z, n.w, f.x), f.y); }`)
      .replace("#include <map_fragment>", `#include <map_fragment>
        {
          float along = vCity.x + vCity.z * 1.37;
          float patches = stainAt(vec2(along * 0.16, vCity.y * 0.22)), mottle = stainAt(vec2(along * 0.85, vCity.y * 1.1));
          float streaks = stainAt(vec2(along * 1.9, vCity.y * 0.09)) * stainAt(vec2(along * 0.31, vCity.y * 0.16));
          float low = vCity.y - cityBase - texture2D(cityMap, (vCity.xz - cityCorner) / citySize).b;
          diffuseColor.rgb *= mix(vec3(0.86, 0.82, 0.76), vec3(1.07, 1.06, 1.04), patches * 0.6 + mottle * 0.4);
          diffuseColor.rgb *= 1.0 - vec3(0.26, 0.3, 0.35) * smoothstep(0.34, 0.8, streaks);
          diffuseColor.rgb *= 1.0 - vec3(0.2, 0.22, 0.25) * exp(-max(low, 0.0) * 1.7) * (0.5 + 0.5 * mottle);
        }`);
  };
  material.customProgramCacheKey = () => `${key} weather`;
}
