// Lights that are seen from far away at night. `planFarLights` was written by Gemini for this map.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial } from "three";
import type { Rect } from "../data/areas";
import { HAZE, HAZE_GLSL } from "./haze";
import { heightOn, townAt, type HillsFile } from "./hills";

/** Metres. x east, z south, y above the sea. */
export interface Lamp { x: number; y: number; z: number }
/** `wide`: the shorter side. */
export interface House { id: number; x: number; z: number; ground: number; height: number; wide: number }
export interface FarLights {
  /** x, y, z of each. */
  position: Float32Array;
  /** Red, green and blue of each, 0 to 1. */
  colour: Float32Array;
  /** Metres across. */
  size: Float32Array;
  /** 0 to 1, so that they do not all go out together. */
  phase: Float32Array;
}
/** Deterministic hash in [0, 1) from integer seed and salt (no Math.random). */
function unit(seed: number, salt: number): number {
  let h = (Math.imul(seed | 0, 0x27d4eb2d) ^ Math.imul(salt | 0, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const pick = (i: number, step: number, u: number): number => { const a = Math.floor(i * step + 1e-9), b = Math.floor((i + 1) * step + 1e-9); return a + Math.floor(u * (b - a)); };
export function planFarLights(lamps: readonly Lamp[], houses: readonly House[], limit: number): FarLights {
  const cap = Math.max(0, Math.floor(limit));
  if (cap === 0 || (lamps.length === 0 && houses.length === 0)) {
    return { position: new Float32Array(0), colour: new Float32Array(0), size: new Float32Array(0), phase: new Float32Array(0) };
  }
  const lampWant = Math.min(lamps.length, houses.length === 0 ? cap : Math.round(cap * 0.45));
  const winWant = lamps.length === 0 ? cap : cap - lampWant;
  const maxWin = houses.length === 0 ? 0 : Math.min(3, Math.max(1, Math.ceil(winWant / houses.length)));
  const totalCap = Math.min(cap, lampWant + houses.length * maxWin);
  const position = new Float32Array(totalCap * 3), colour = new Float32Array(totalCap * 3);
  const size = new Float32Array(totalCap), phase = new Float32Array(totalCap);
  let count = 0;
  const push = (x: number, y: number, z: number, key: number, isLamp: boolean): void => {
    if (count >= totalCap) return;
    const i3 = count * 3, tone = unit(key, 11), v = unit(key, 17);
    position[i3] = x; position[i3 + 1] = y; position[i3 + 2] = z;
    if (tone < (isLamp ? 0.88 : 0.78)) {
      colour[i3] = 0.92 + 0.08 * v; colour[i3 + 1] = 0.72 + 0.14 * v; colour[i3 + 2] = 0.44 + 0.16 * v;
    } else {
      colour[i3] = 0.74 + 0.10 * v; colour[i3 + 1] = 0.83 + 0.09 * v; colour[i3 + 2] = 0.92 + 0.08 * v;
    }
    size[count] = isLamp ? 1.1 + 1.1 * unit(key, 23) : 0.65 + 0.95 * unit(key, 23);
    phase[count] = unit(key, 29);
    count++;
  };
  if (lampWant > 0 && lamps.length > 0) {
    const step = lamps.length / lampWant;
    for (let i = 0; i < lampWant; i++) {
      const idx = pick(i, step, unit(i, 3));
      const lp = lamps[idx];
      push(lp.x, lp.y, lp.z, idx * 2 + 1, true);
    }
  }
  if (houses.length > 0 && count < totalCap) {
    const rem = totalCap - count, nH = houses.length;
    for (let pass = 0; pass < maxWin && count < totalCap; pass++) {
      const need = Math.min(nH, rem - pass * nH);
      if (need <= 0) break;
      const step = nH / need;
      for (let i = 0; i < need && count < totalCap; i++) {
        const idx = pick(i, step, unit(i + pass * 997, 5));
        const h = houses[idx], key = (h.id * 7 + pass * 31 + 2) | 0;
        const margin = Math.min(1.5, h.height * 0.25);
        const y = h.ground + margin + unit(key, 37) * Math.max(0.5, h.height - margin * 1.8);
        const ang = unit(key, 41) * Math.PI * 2, rad = h.wide * 0.35;
        push(h.x + Math.cos(ang) * rad, y, h.z + Math.sin(ang) * rad, key, false);
      }
    }
  }
  return count === totalCap
    ? { position, colour, size, phase }
    : { position: position.subarray(0, count * 3), colour: colour.subarray(0, count * 3), size: size.subarray(0, count), phase: phase.subarray(0, count) };
}

const AMOUNT = { high: 7000, low: 2600 } as const;
/** One house or one lamp may stand in each square of this size. */
const PLOT_M = 62;
/** Houses on the hills are only drawn for looks, so their lights stand where that drawing has a town. */
const TOWN_FROM = 0.3, HOUSE_M = 9, LAMP_M = 7;

/** The towns on the hills around the map. Nothing inside `map`, where the real houses stand. */
export function hillTowns(file: HillsFile, map: Rect): { lamps: Lamp[]; houses: House[] } {
  const lamps: Lamp[] = [], houses: House[] = [], rows = file.heights.length / file.cols;
  const across = Math.floor(((file.cols - 1) * file.step) / PLOT_M), down = Math.floor(((rows - 1) * file.step) / PLOT_M);
  for (let row = 0, id = 0; row < down; row++) for (let column = 0; column < across; column++, id++) {
    const x = file.minX + (column + unit(id, 51)) * PLOT_M, z = file.minZ + (row + unit(id, 53)) * PLOT_M;
    if (x > map.minX - 20 && x < map.maxX + 20 && z > map.minZ - 20 && z < map.maxZ + 20) continue;
    const town = townAt(x, z);
    if (town < TOWN_FROM || unit(id, 57) > town) continue;
    const ground = heightOn(file, x, z);
    if (unit(id, 59) < 0.35) lamps.push({ x, y: ground + LAMP_M, z }); else houses.push({ id, x, z, ground: ground + 2, height: HOUSE_M, wide: 14 });
  }
  return { lamps, houses };
}

export interface HillLights { points: Points; /** `amount`: how much night it is, 0 to 1. `share`: how many windows are lit, 0 to 1. `density`: of the haze, see haze.ts. */ show(amount: number, share: number, density: number): void; setHeight(pixels: number): void }

/** All of them in one drawing call, and no light of three.js. */
export function createHillLights(file: HillsFile, map: Rect, quality: "high" | "low"): HillLights {
  const { lamps, houses } = hillTowns(file, map), { position, colour, size, phase } = planFarLights(lamps, houses, AMOUNT[quality]);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("tint", new BufferAttribute(colour, 3));
  geometry.setAttribute("size", new BufferAttribute(size, 1));
  geometry.setAttribute("phase", new BufferAttribute(phase, 1));
  const uniforms = { amount: { value: 0 }, share: { value: 1 }, density: { value: HAZE.night.density }, halfHeight: { value: 400 } };
  const points = new Points(geometry, new ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: AdditiveBlending, uniforms,
    vertexShader: `
      attribute vec3 tint; attribute float size; attribute float phase; uniform float halfHeight; uniform float share; uniform float density; varying vec3 vTint; varying float vSeen;
      ${HAZE_GLSL}
      void main() {
        vec4 seen = modelViewMatrix * vec4(position, 1.0);
        float away = length(seen.xyz), wide = size * 2.6 * projectionMatrix[1][1] * halfHeight / max(away, 1.0);
        gl_PointSize = clamp(wide, 2.0, 8.0);
        // What would be smaller than that gives less light instead.
        vSeen = step(phase, share) * mix(0.5, 1.0, clamp(wide / 2.0, 0.0, 1.0)) * (1.0 - hazeAt(away, cameraPosition.y, position.y, density, ${HAZE.night.falloffM.toFixed(1)}, 0.8));
        // Additive light on a blue night turns white, so the warm ones are a little warmer.
        vTint = tint * vec3(1.5, 1.2, 0.85);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `
      uniform float amount; varying vec3 vTint; varying float vSeen;
      void main() {
        gl_FragColor = vec4(vTint * smoothstep(1.0, 0.1, length(gl_PointCoord - 0.5) * 2.0) * vSeen * amount, 1.0);
      }`,
  }));
  points.name = "hill lights";
  points.frustumCulled = false;
  points.visible = false;
  return {
    points,
    show: (amount, share, density) => {
      uniforms.density.value = density;
      points.visible = amount > 0.05;
      uniforms.amount.value = amount;
      uniforms.share.value = share;
    },
    setHeight: (pixels) => { uniforms.halfHeight.value = pixels / 2; },
  };
}
