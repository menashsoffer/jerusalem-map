import { CanvasTexture, Color, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Vector2, type Texture } from "three";
import { randomFrom } from "../data/random";
import { BAY_M, BAYS, newSheet, paintRoof, paintStone, paintTiles, paintWall, STOREY_M, STOREYS, WALL_KINDS, type Sheet } from "./facadePaint";
import { newContext } from "./paintKit";
import { createShopGlass } from "./shopGlass";
import { shopRooms, shopSigns } from "./shopPaint";
import { weather } from "./stoneAge";
import type { Surroundings } from "./surroundings";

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
  /** 0 = noon, 1 = night. */
  setNight(amount: number): void;
  /** Lets every wall take part in the light of the city, and ages the stone. Call once. */
  dress(surroundings: Surroundings): void;
}

const NIGHT_GLOW = 1.5;
const SIGN_GLOW = 0.6;

/** Turns "how far things stand out" into a normal map, so that sunlight rakes over the stone. */
export function toNormals(relief: CanvasRenderingContext2D, size: number, strength: number): HTMLCanvasElement {
  const source = relief.getImageData(0, 0, size, size).data, context = newContext(size), image = context.createImageData(size, size);
  const at = (x: number, y: number): number => source[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i += 4) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * strength, ny = (at(x, y + 1) - at(x, y - 1)) * strength, length = Math.hypot(nx, ny, 1);
      image.data[i] = (nx / length) * 127 + 128;
      image.data[i + 1] = (ny / length) * 127 + 128;
      image.data[i + 2] = (1 / length) * 127 + 128;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return context.canvas;
}

export function createFacadeSet(quality: "high" | "low"): FacadeSet {
  const size = quality === "high" ? 1024 : 512;
  const lit: MeshStandardMaterial[] = [];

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
    setNight: (amount) => {
      for (const material of lit) material.emissiveIntensity = amount * NIGHT_GLOW;
      signs.emissiveIntensity = amount * SIGN_GLOW;
      glass.setNight(amount);
    },
    dress: (surroundings) => {
      for (const material of [...walls, plain, glass.material, signs, flatRoof, redTileRoof]) surroundings.apply(material);
      for (const material of [...walls, plain]) weather(material);
      glass.dress();
    },
  };
}
