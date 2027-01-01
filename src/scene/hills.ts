import { BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial } from "three";
import { WEATHERED, type Surroundings } from "./surroundings";

/** public/data/hills.json: whole metres above the sea, row by row from the north-west. See tools/build_hills.py. */
export interface HillsFile { minX: number; minZ: number; step: number; cols: number; heights: readonly number[] }

/** Soil and dry grass, green slopes, and the desert that begins behind the Mount of Olives. */
const SOIL = new Color("#a99d78"), GREEN = new Color("#727c55"), DESERT = new Color("#c4ad82");
const DESERT_FROM_M = 2200, DESERT_TO_M = 6000;

const share = (from: number, to: number, value: number): number => Math.min(1, Math.max(0, (value - from) / (to - from)));
/** Broad patches that look the same on every visit. */
const patches = (x: number, z: number): number => 0.5 + 0.25 * Math.sin(x / 610 + Math.sin(z / 730) * 2) + 0.25 * Math.sin(z / 470 + Math.sin(x / 890) * 2.4);

export function hillsGeometry({ minX, minZ, step, cols, heights }: HillsFile): BufferGeometry {
  const rows = heights.length / cols;
  if (!Number.isInteger(rows) || rows < 2 || cols < 2 || !(step > 0)) throw new Error("The heights of the hills are not a grid.");
  const position = new Float32Array(heights.length * 3), colour = new Float32Array(heights.length * 3), index: number[] = [], mixed = new Color();
  heights.forEach((height, i) => {
    const x = minX + (i % cols) * step, z = minZ + Math.floor(i / cols) * step;
    position.set([x, height, z], i * 3);
    mixed.copy(SOIL).lerp(GREEN, share(0.3, 0.75, patches(x, z))).lerp(DESERT, share(DESERT_FROM_M, DESERT_TO_M, x));
    colour.set([mixed.r, mixed.g, mixed.b], i * 3);
    if (i % cols === cols - 1 || i + cols >= heights.length) return;
    index.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("color", new BufferAttribute(colour, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** The ground around the map up to the horizon. Houses and trees on it are only specks of colour, drawn for looks. */
export function createHills(file: HillsFile, weather: Surroundings["weather"]): Mesh {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.4 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weather);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vSpot; uniform float cityWet; uniform float citySnow;
      float speck(vec2 cell) { vec3 p = fract(vec3(cell.xyx) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float town = smoothstep(5200.0, 2200.0, length(vSpot.xz - vec2(-700.0, 200.0))) * smoothstep(0.35, 0.6, speck(floor(vSpot.xz / 420.0)) * 0.5 + 0.3);
        vec2 plot = vSpot.xz * mat2(0.91, 0.41, -0.41, 0.91) / vec2(24.0, 31.0);
        // Each row of houses begins at another place, so they don't stand like a grid.
        plot.x += speck(vec2(floor(plot.y), 3.0)) * 7.0;
        vec2 inPlot = abs(fract(plot) - 0.5);
        float luck = speck(floor(plot)), box = step(max(inPlot.x, inPlot.y), 0.18 + 0.2 * luck);
        // From far away single houses would only flicker.
        float near = 1.0 - smoothstep(1500.0, 5000.0, distance(vSpot, cameraPosition));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.62, 0.55, 0.43), vec3(0.5, 0.42, 0.33), fract(luck * 7.0)), town * mix(0.4, 0.85 * box * step(0.35, luck), near));
        diffuseColor.rgb *= 1.0 - 0.35 * near * step(0.72, speck(floor(vSpot.xz / 9.0) + 17.0)) * (1.0 - town * box);`)
      .replace("#include <lights_physical_fragment>", `${WEATHERED}\n#include <lights_physical_fragment>`);
  };
  const mesh = new Mesh(hillsGeometry(file), material);
  mesh.name = "hills";
  return mesh;
}
