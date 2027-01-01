import { CanvasTexture, Color, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Vector2, type Texture } from "three";
import { randomFrom } from "../data/random";
import { BAY_M, BAYS, newSheet, paintRoof, paintStone, paintTiles, paintWall, STOREY_M, STOREYS, WALL_KINDS, type Sheet } from "./facadePaint";
import { newContext } from "./paintKit";
import { createShopGlass } from "./shopGlass";
import { shopRooms, shopSigns } from "./shopPaint";
import { weather } from "./stoneAge";
import type { Surroundings } from "./surroundings";
import { litShare, WINDOW_GLSL } from "./windowLight";

export interface FacadeSet {
  walls: readonly MeshStandardMaterial[];
  /** Stone without windows: for feet, tops and narrow sides of walls. */
  plain: MeshStandardMaterial;
  /** Glass with a painted room behind it, see shopGlass.ts. */
  shopfront: MeshStandardMaterial;
  /** Signs over shops. They keep their own colours. */
  signs: MeshStandardMaterial;
  flatRoof: MeshStandardMaterial;
  redTileRoof: MeshStandardMaterial;
  /** 0 = noon, 1 = night. `clock`: the hour in Jerusalem, because late at night most windows are dark. */
  setNight(amount: number, clock: number): void;
  /** Lets every wall take part in the light of the city, and ages the stone. Call once. */
  dress(surroundings: Surroundings): void;
}

const NIGHT_GLOW = 1.5;
const SIGN_GLOW = 0.6;

/** Most windows are lit at this hour, and the painted pictures show that hour. */
const FULL_HOUR = 20;

/** Each window of each house goes dark at its own time. The walls carry the number of their house in the attribute "house". Call after everything else that changes the shader. */
function keepHours(material: MeshStandardMaterial, clock: { value: number }): void {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.clock = clock;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float house; flat varying float vHouse;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHouse = house;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float clock; flat varying float vHouse;\n${WINDOW_GLSL}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        vec3 pane = vec3(floor(vEmissiveMapUv * vec2(${BAYS}.0, ${STOREYS}.0)), vHouse);
        pane = fract(pane * 0.1031); pane += dot(pane, pane.zyx + 31.32);
        totalEmissiveRadiance *= litWindow(fract((pane.x + pane.y) * pane.z) * ${litShare("home", FULL_HOUR).toFixed(4)}, 0.0, clock);`);
  };
  material.customProgramCacheKey = () => `${key} hours`;
}

/** Turns "how far things stand out" into a normal map, so that sunlight rakes over the stone. */
export function toNormals(relief: CanvasRenderingContext2D, size: number, strength: number): HTMLCanvasElement {
  const source = relief.getImageData(0, 0, size, size).data, context = newContext(size), image = context.createImageData(size, size);
  // Runs over millions of pixels before the first picture, so it only does plain sums.
  const { data } = image, share = strength / 255, row = size * 4, last = row - 4;
  for (let y = 0, i = 0; y < size; y++) {
    const here = y * row, above = y === 0 ? (size - 1) * row : here - row, below = y === size - 1 ? 0 : here + row;
    for (let x = 0; x < row; x += 4, i += 4) {
      const nx = (source[here + (x === 0 ? last : x - 4)] - source[here + (x === last ? 0 : x + 4)]) * share, ny = (source[below + x] - source[above + x]) * share, part = 127 / Math.sqrt(nx * nx + ny * ny + 1);
      data[i] = nx * part + 128;
      data[i + 1] = ny * part + 128;
      data[i + 2] = part + 128;
      data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return context.canvas;
}

export function createFacadeSet(quality: "high" | "low"): FacadeSet {
  const size = quality === "high" ? 1024 : 512;
  const lit: MeshStandardMaterial[] = [], clock = { value: FULL_HOUR };

  const build = (name: string, widthM: number, heightM: number, relief: number, paint: (sheet: Sheet, random: () => number) => void, hasGlass = false): MeshStandardMaterial => {
    const sheet = newSheet(size, widthM, heightM);
    paint(sheet, randomFrom(`facade ${name}`));
    const toTexture = (canvas: HTMLCanvasElement, isColour: boolean): Texture => {
      const texture = new CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = RepeatWrapping;
      if (isColour) texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = quality === "high" ? 8 : 4;
      texture.repeat.set(1 / widthM, 1 / heightM);
      return texture;
    };
    const material = new MeshStandardMaterial({
      map: toTexture(sheet.colour.canvas, true), normalMap: toTexture(toNormals(sheet.relief, size, relief), false), vertexColors: true, roughness: 0.92,
    });
    material.normalScale = new Vector2(1, 1);
    if (hasGlass) {
      const glass = toTexture(sheet.glass.canvas, false);
      Object.assign(material, { roughnessMap: glass, metalnessMap: glass, roughness: 1, metalness: 1 });
      material.emissiveMap = toTexture(sheet.glow.canvas, true);
      material.emissive = new Color("#ffffff");
      material.emissiveIntensity = 0;
      lit.push(material);
    }
    return material;
  };
  const wallSize = [BAYS * BAY_M, STOREYS * STOREY_M] as const;
  const walls = Array.from({ length: WALL_KINDS }, (_, kind) => build(`wall ${kind}`, ...wallSize, 1.6, (sheet, random) => paintWall(sheet, kind, random), true));
  const plain = build("plain", ...wallSize, 1.6, (sheet, random) => paintStone(sheet, random, "chiselled"));
  const flatRoof = build("roof", 12, 12, 0.6, paintRoof), redTileRoof = build("tiles", 6, 6, 2.2, paintTiles), glass = createShopGlass(shopRooms(quality));
  // A roof is one thin face. Without this it throws no shade, and sunlight reaches into the shops below.
  flatRoof.shadowSide = redTileRoof.shadowSide = DoubleSide;
  const words = shopSigns(quality), signs = new MeshStandardMaterial({ map: words, emissiveMap: words, emissive: "#ffffff", emissiveIntensity: 0, vertexColors: true, roughness: 0.55 });
  return {
    walls, plain, shopfront: glass.material, signs, flatRoof, redTileRoof,
    setNight: (amount, hour) => {
      clock.value = hour;
      // Shops close earlier than people go to bed.
      const shops = Math.min(1, litShare("shop", hour) / litShare("shop", FULL_HOUR));
      for (const material of lit) material.emissiveIntensity = amount * NIGHT_GLOW;
      signs.emissiveIntensity = amount * SIGN_GLOW * (0.4 + 0.6 * shops);
      glass.setNight(amount, shops);
    },
    dress: (surroundings) => {
      for (const material of [...walls, plain, glass.material, signs, flatRoof, redTileRoof]) surroundings.apply(material);
      for (const material of [...walls, plain]) weather(material);
      for (const material of walls) keepHours(material, clock);
      glass.dress();
    },
  };
}
