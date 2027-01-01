import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, ShaderChunk, Vector2, type MeshStandardMaterial } from "three";
import type { City } from "../data/cityData";
import type { Rect } from "../data/areas";
import { groundAt } from "./terrain";

/**
 * A map of the whole city, seen from above, that every material reads:
 * how much sky a spot sees between the houses, how much lamp light reaches it, and how high the ground is.
 * It gives narrow streets their shade and walls their warm light at night without any extra lights.
 */
export interface Surroundings {
  /** `look: true` also reads the per-vertex "look" of small objects, see parts.ts. `grain` adds earth and grass detail up close. `lamplit` lets only the corners glow that say so, see joined.ts. `matte` is for leaves: their light falls as on one round crown, whose rim would mirror the whole sky and turn white. */
  apply(material: MeshStandardMaterial, options?: { look?: boolean; grain?: boolean; lamplit?: boolean; wind?: Wind; matte?: boolean }): void;
  /** Moves the wind on. Not called while movement is paused, so everything stands still. */
  blow(seconds: number): void;
  setNight(amount: number): void;
  /** How wet the ground is and how much snow lies on whatever faces the sky, 0 to 1. */
  setWeather(wet: number, snow: number): void;
  /** The same two numbers, for materials that are not dressed here. */
  weather: { cityWet: { value: number }; citySnow: { value: number } };
  /** Takes in the houses, lamps and ground of an area. Before that its streets count as open and unlit. */
  fill(city: City, moreLights?: readonly Glow[]): void;
}

/** The map that all areas share: how far it reaches and the lowest ground on it. */
export interface Extent { rect: Rect; lowest: number }

/** How a plant moves: metres at the top, waves in a second, how much stiffer the foot is than the top, and how far single leaves shake. */
export interface Wind { height: number; bend: number; speed: number; stiff: number; flutter: number }

const DIRECTIONS = 12;
const REACHES_M = [4, 8, 13, 20, 32, 50];
const OUT_OF_WALL_M = 2.4;
/** Heights are kept from the middle of the hills, because a half float is more exact near zero. */
const MIDDLE_M = 95;

/** One number for each cell of the map. */
interface Grid { minX: number; minZ: number; cell: number; cols: number; rows: number }
/** Cells from and up to, but without the last. */
interface Window { left: number; right: number; top: number; bottom: number }

function rasteriseHeights(buildings: City["buildings"], { minX, minZ, cell, cols, rows }: Grid, heights: Float32Array): void {
  for (const { ring, height } of buildings) {
    let top = Infinity, low = -Infinity;
    for (let i = 1; i < ring.length; i += 2) { top = Math.min(top, ring[i]); low = Math.max(low, ring[i]); }
    for (let row = Math.max(0, Math.ceil((top - minZ) / cell - 0.5)); row < rows && minZ + (row + 0.5) * cell <= low; row++) {
      const z = minZ + (row + 0.5) * cell, cuts: number[] = [];
      for (let i = 0, last = ring.length - 2; i < ring.length; last = i, i += 2) {
        const az = ring[last + 1], bz = ring[i + 1];
        if (az > z !== bz > z) cuts.push(ring[last] + ((z - az) / (bz - az)) * (ring[i] - ring[last]));
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        const from = Math.max(0, Math.ceil((cuts[i] - minX) / cell - 0.5));
        const to = Math.min(cols - 1, Math.floor((cuts[i + 1] - minX) / cell - 0.5));
        for (let column = from; column <= to; column++) heights[row * cols + column] = Math.max(heights[row * cols + column], height);
      }
    }
  }
}

function openSky(heights: Float32Array, { cols, rows, cell }: Grid, { left, right, top, bottom }: Window): Float32Array {
  // Runs over a million cells before the first picture, so the steps lie in plain lists: for each direction one step for each reach.
  const reaches = REACHES_M.length, stepX = new Int32Array(DIRECTIONS * reaches), stepZ = new Int32Array(DIRECTIONS * reaches), stepAt = new Int32Array(DIRECTIONS * reaches);
  for (let i = 0; i < stepX.length; i++) {
    const angle = (Math.floor(i / reaches) / DIRECTIONS) * Math.PI * 2, reach = REACHES_M[i % reaches];
    stepX[i] = Math.round((Math.cos(angle) * reach) / cell);
    stepZ[i] = Math.round((Math.sin(angle) * reach) / cell);
    stepAt[i] = stepZ[i] * cols + stepX[i];
  }
  const edge = Math.ceil(REACHES_M[reaches - 1] / cell);
  const open = new Float32Array((right - left) * (bottom - top));
  for (let row = top, at = 0; row < bottom; row++) {
    for (let column = left; column < right; column++, at++) {
      const cellAt = row * cols + column, isInner = column >= edge && column < cols - edge && row >= edge && row < rows - edge;
      let sum = 0;
      for (let i = 0; i < stepAt.length;) {
        let steepest = 0;
        for (let k = 0; k < reaches; k++, i++) {
          if (!isInner) { const x = column + stepX[i], z = row + stepZ[i]; if (x < 0 || z < 0 || x >= cols || z >= rows) continue; }
          const steep = heights[cellAt + stepAt[i]] / REACHES_M[k];
          if (steep > steepest) steepest = steep;
        }
        sum += 1 / (1 + steepest * steepest);
      }
      open[at] = sum / DIRECTIONS;
    }
  }
  return open;
}

/** A soft patch of warm light on the ground at night. */
export interface Glow { x: number; z: number; reachM: number; power: number }

const lampGlow = ({ x, z, turn, low }: City["street"]["lamps"][number]): Glow => {
  const arm = low ? 0 : 1.6;
  return { x: x + Math.cos(turn) * arm, z: z + Math.sin(turn) * arm, reachM: low ? 6 : 8.5, power: low ? 0.8 : 1 };
};

function addLight(glows: readonly Glow[], { minX, minZ, cell, cols, rows }: Grid, light: Float32Array): void {
  for (const { x, z, reachM: wide, power } of glows) {
    const reach = Math.ceil((wide * 2.2) / cell), cx = (x - minX) / cell - 0.5, cz = (z - minZ) / cell - 0.5;
    for (let row = Math.max(0, Math.round(cz) - reach); row <= Math.min(rows - 1, Math.round(cz) + reach); row++) {
      for (let column = Math.max(0, Math.round(cx) - reach); column <= Math.min(cols - 1, Math.round(cx) + reach); column++) {
        const away = (Math.hypot(column - cx, row - cz) * cell) / wide;
        light[row * cols + column] += Math.exp(-away * away * 1.6) * power;
      }
    }
  }
}

/** Rain darkens stone and makes the ground shine. Snow lies only on what faces the sky, so the walls stay stone. */
export const WEATHERED = `if (cityWet + citySnow > 0.0) {
  float toSky = smoothstep(0.55, 0.9, inverseTransformDirection(normal, viewMatrix).y);
  diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - cityWet * mix(0.12, 0.36, toSky)), vec3(0.86, 0.88, 0.92), citySnow * toSky * 0.92);
  roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.3), cityWet * toSky * 0.7 * (1.0 - citySnow));
}`;

export function createSurroundings({ rect, lowest }: Extent, quality: "high" | "low"): Surroundings {
  const base = lowest + MIDDLE_M;
  const cell = quality === "high" ? 2.5 : 4, { minX, minZ } = rect;
  const cols = Math.ceil((rect.maxX - minX) / cell), rows = Math.ceil((rect.maxZ - minZ) / cell), grid: Grid = { minX, minZ, cell, cols, rows };
  const heights = new Float32Array(cols * rows), lamps = new Float32Array(cols * rows), texels = new Uint16Array(cols * rows * 4);
  const one = DataUtils.toHalfFloat(1);
  for (let at = 0; at < texels.length; at += 4) texels[at] = texels[at + 3] = one;
  const filled = new WeakSet<readonly unknown[]>();
  const map = new DataTexture(texels, cols, rows, RGBAFormat, HalfFloatType);
  map.minFilter = map.magFilter = LinearFilter;
  map.wrapS = map.wrapT = ClampToEdgeWrapping;
  map.needsUpdate = true;

  const weather = { cityWet: { value: 0 }, citySnow: { value: 0 } };
  const uniforms = {
    ...weather,
    cityMap: { value: map }, cityCorner: { value: new Vector2(minX, minZ) },
    citySize: { value: new Vector2(cols * cell, rows * cell) }, cityBase: { value: base }, cityNight: { value: 0 }, cityTime: { value: 0 },
  };
  return {
    fill: (city, moreLights = []) => {
      // An area that comes back after it was put away is still here.
      if (filled.has(city.lines)) return;
      filled.add(city.lines);
      const { terrain } = city, edge = Math.ceil(REACHES_M[REACHES_M.length - 1] / cell);
      rasteriseHeights(city.buildings, grid, heights);
      addLight([...city.street.lamps.map(lampGlow), ...moreLights], grid, lamps);
      // A little more than the area itself, because its houses also shade the streets just over the border.
      const own: Window = {
        left: Math.round((terrain.minX - minX) / cell), right: Math.min(cols, Math.round((terrain.minX + (terrain.cols - 1) * terrain.step - minX) / cell)),
        top: Math.round((terrain.minZ - minZ) / cell), bottom: Math.min(rows, Math.round((terrain.minZ + (terrain.rows - 1) * terrain.step - minZ) / cell)),
      };
      const wide: Window = { left: Math.max(0, own.left - edge), right: Math.min(cols, own.right + edge), top: Math.max(0, own.top - edge), bottom: Math.min(rows, own.bottom + edge) };
      const open = openSky(heights, grid, wide);
      for (let row = wide.top, i = 0; row < wide.bottom; row++) {
        for (let column = wide.left; column < wide.right; column++, i++) {
          const at = (row * cols + column) * 4;
          texels[at] = DataUtils.toHalfFloat(open[i]);
          texels[at + 1] = DataUtils.toHalfFloat(lamps[at / 4]);
          if (column < own.left || column >= own.right || row < own.top || row >= own.bottom) continue;
          texels[at + 2] = DataUtils.toHalfFloat(groundAt(terrain, minX + (column + 0.5) * cell, minZ + (row + 0.5) * cell) - base);
        }
      }
      map.needsUpdate = true;
    },
    weather,
    setWeather: (wet, snow) => { weather.cityWet.value = wet; weather.citySnow.value = snow; },
    setNight: (amount) => { uniforms.cityNight.value = amount; },
    blow: (seconds) => { uniforms.cityTime.value += seconds; },
    apply: (material, { look = false, grain = false, lamplit = false, wind, matte = false } = {}) => {
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>\nvarying vec3 vCity;\n${look ? "attribute vec4 look; varying vec4 vLook;" : ""}`)
          .replace("#include <fog_vertex>", `#include <fog_vertex>
            vec4 cityPoint = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              cityPoint = instanceMatrix * cityPoint;
            #endif
            vCity = (modelMatrix * cityPoint).xyz;`);
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>
            uniform sampler2D cityMap; uniform vec2 cityCorner; uniform vec2 citySize; uniform float cityBase; uniform float cityNight; uniform float cityWet; uniform float citySnow;
            varying vec3 vCity;\n${look ? "varying vec4 vLook;" : ""}`)
          .replace("#include <lights_physical_fragment>", `${WEATHERED}\n#include <lights_physical_fragment>`)
          .replace("#include <aomap_fragment>", `
            vec3 outward = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
            vec3 around = texture2D(cityMap, (vCity.xz + outward.xz * ${OUT_OF_WALL_M.toFixed(1)} - cityCorner) / citySize).rgb;
            float above = max(vCity.y - cityBase - around.b, 0.0);
            float sky = mix(around.r, 1.0, smoothstep(0.0, 24.0, above));
            sky *= 0.62 + 0.38 * smoothstep(0.0, 2.6, above + max(outward.y, 0.0) * 3.0);
            reflectedLight.indirectDiffuse *= sky;
            reflectedLight.indirectSpecular *= mix(sky, 1.0, 0.35);
            float lamp = around.g * exp(-above * above / 42.0) * cityNight * (0.62 + 0.38 * outward.y);
            reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * vec3(1.0, 0.68, 0.36) * lamp * 4.2;
            ${matte ? "reflectedLight.indirectSpecular *= 0.12; reflectedLight.directSpecular *= 0.2;" : ""}`);
        if (wind) {
          const { height, bend, speed, stiff, flutter } = wind, number = (value: number): string => value.toFixed(3);
          shader.vertexShader = shader.vertexShader
            .replace("#include <common>", "#include <common>\nuniform float cityTime;")
            .replace("#include <begin_vertex>", `#include <begin_vertex>
              #ifdef USE_INSTANCING
                vec3 root = instanceMatrix[3].xyz;
                // Gusts travel over the city from the west, so trees beside each other move one after the other.
                float when = cityTime * ${number(speed)} - root.x * 0.045 - root.z * 0.02;
                float gust = 0.45 + 0.55 * sin(cityTime * 0.31 - root.x * 0.012) * sin(cityTime * 0.17 + root.z * 0.009);
                float bow = pow(clamp(position.y / ${number(height)}, 0.0, 1.0), ${number(stiff)}) * ${number(bend)};
                vec3 push = vec3(0.35 + sin(when * 2.1) + 0.4 * sin(when * 4.7 + 1.3), 0.0, 0.45 * sin(when * 1.7 + 0.8)) * bow * gust;
                float shake = ${number(flutter)} * (0.35 + 0.65 * gust);
                push += shake * vec3(sin(cityTime * 5.3 + position.y * 3.1 + position.x * 4.0), sin(cityTime * 6.1 + position.z * 4.3), sin(cityTime * 4.7 + position.x * 3.7 + root.x));
                // The push is meant for the city, the corner still lies in the tree's own turned space.
                transformed += push * mat3(instanceMatrix) / dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz);
              #endif`);
          // Both faces of a leaf get the light of the crown, so none turns black from behind.
          shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0"))
            // Leaves right before the eye would cover the whole picture.
            .replace("#include <alphatest_fragment>", "#include <alphatest_fragment>\nif (distance(vCity, cameraPosition) < 2.6) discard;");
        }
        if (grain) {
          shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>", `#include <common>
              float grit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
                vec4 n = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.55);
                return mix(mix(n.x, n.y, f.x), mix(n.z, n.w, f.x), f.y); }`)
            .replace("#include <color_fragment>", "diffuseColor.rgb *= 0.72 + 0.24 * grit(vCity.xz * 0.35) + 0.2 * grit(vCity.xz * 1.9) + 0.18 * grit(vCity.xz * 9.0);");
        }
        if (lamplit) {
          shader.vertexShader = shader.vertexShader
            .replace("#include <common>", "#include <common>\nattribute float lamplit; varying float vLamplit;")
            .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLamplit = lamplit;");
          shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>", "#include <common>\nvarying float vLamplit;")
            .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vLamplit;");
        }
        if (!look) return;
        shader.vertexShader = shader.vertexShader
          .replace("#include <color_vertex>", `
            vLook = look;
            vColor = vec4(color, 1.0);
            #ifdef USE_INSTANCING_COLOR
              vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, look.x);
            #endif`)
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            #ifdef USE_INSTANCING
              // Legs swing as the figure moves along; look.w says how far and which leg.
              transformed.x += look.w * sin((instanceMatrix[3].x + instanceMatrix[3].z) * 4.0) * max(0.0, 0.85 - position.y);
            #endif`);
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <roughnessmap_fragment>", "float roughnessFactor = 1.0 - vLook.y;")
          .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vColor.rgb * vLook.z * cityNight * 3.0;");
      };
      material.customProgramCacheKey = () => `city ${look} ${grain} ${lamplit} ${matte} ${JSON.stringify(wind ?? null)}`;
    },
  };
}
