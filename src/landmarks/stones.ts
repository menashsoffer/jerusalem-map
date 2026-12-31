import { CanvasTexture, Color, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import { randomFrom } from "../data/random";
import { newContext, wrapped } from "../scene/paintKit";
import { toNormals } from "../scene/stoneFacade";
import type { Skin } from "./mason";

type StoneSkin = "ashlar" | "rough" | "rampart";

interface Stone {
  /** Metres that one picture covers. */
  size: number; courses: number;
  /** Shortest and longest block, metres. */
  block: readonly [number, number];
  /** Lightness of the blocks and how much it differs between them, and the same for how far they stand out. */
  light: readonly [number, number]; relief: readonly [number, number];
  joint: number; bump: number; dirt: number; warm: number;
}

/** Pale on purpose: each landmark tints its stone. Course heights follow the photos named in THIRD-PARTY.md. */
const STONES: Record<StoneSkin, Stone> = {
  // Sawn blocks in even courses.
  ashlar: { size: 6, courses: 18, block: [0.45, 0.95], light: [86, 9], relief: [140, 14], joint: 1.1, bump: 1.1, dirt: 0.1, warm: 7 },
  // Blocks whose faces were left as they broke.
  rough: { size: 6, courses: 17, block: [0.38, 0.85], light: [86, 10], relief: [150, 70], joint: 2, bump: 2.6, dirt: 0.13, warm: 6 },
  // Large blocks of many ages, with dark weathering.
  rampart: { size: 12, courses: 24, block: [0.45, 1.25], light: [77, 20], relief: [150, 80], joint: 2.2, bump: 2.4, dirt: 0.34, warm: 12 },
};

function paint(kind: StoneSkin, size: number): { colour: HTMLCanvasElement; normals: HTMLCanvasElement } {
  const { size: metres, courses, block, light, relief, joint, bump, dirt, warm } = STONES[kind], random = randomFrom(`landmark ${kind}`);
  const colour = newContext(size), height = newContext(size, size, true), course = size / courses, scale = size / metres, gap = (joint * size) / 1024;
  colour.fillStyle = "hsl(36 20% 56%)";
  colour.fillRect(0, 0, size, size);
  height.fillStyle = "rgb(70,70,70)";
  height.fillRect(0, 0, size, size);
  for (let row = 0; row < courses; row++) {
    const start = random() * size;
    for (let x = 0; x < size - 1;) {
      let wide = (block[0] + random() * (block[1] - block[0])) * scale;
      if (size - x - wide < block[0] * scale) wide = size - x;
      const tone = light[0] + (random() - 0.5) * light[1], hue = 33 + random() * warm, level = relief[0] + (random() - 0.5) * relief[1], at = (start + x) % size;
      wrapped(size, at, row * course, size, (px, py) => {
        colour.fillStyle = `hsl(${hue} ${14 + random() * 12}% ${tone}%)`;
        colour.fillRect(px + gap / 2, py + gap / 2, wide - gap, course - gap);
        height.fillStyle = `rgb(${level},${level},${level})`;
        height.fillRect(px + gap / 2, py + gap / 2, wide - gap, course - gap);
      });
      x += wide;
    }
  }
  // Grit and chips. On broken stone they are what catches the light.
  for (let i = 0; i < size * (kind === "ashlar" ? 14 : 46); i++) {
    const x = random() * size, y = random() * size, grain = 1 + random() * size * (kind === "ashlar" ? 0.003 : 0.0075), isUp = random() > 0.5;
    height.fillStyle = isUp ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.15)";
    height.fillRect(x, y, grain, grain);
    colour.fillStyle = isUp ? "rgba(255,250,238,0.12)" : "rgba(92,74,50,0.10)";
    colour.fillRect(x, y, grain, grain);
  }
  // Soot, lichen and rain.
  for (let i = 0; i < 90; i++) {
    const x = random() * size, y = random() * size, reach = size * (0.02 + random() * 0.08), spot = colour.createRadialGradient(0, 0, 0, 0, 0, reach);
    spot.addColorStop(0, `rgba(${random() < 0.7 ? "70,64,54" : "150,118,70"},${dirt * (0.3 + random() * 0.7)})`);
    spot.addColorStop(1, "rgba(80,70,55,0)");
    wrapped(size, x, y, reach, (px, py) => {
      colour.save();
      colour.translate(px, py);
      colour.scale(0.55 + random() * 0.2, 1);
      colour.fillStyle = spot;
      colour.fillRect(-reach, -reach, reach * 2, reach * 2);
      colour.restore();
    });
  }
  return { colour: colour.canvas, normals: toNormals(height, size, bump) };
}

/** Metres that one picture of the ceramic tiles covers. */
const TILEWORK_M = 3.2;

/** Blue ceramic with stars and leaves, drawn from scratch in the spirit of Ottoman tiles. */
function paintTilework(size: number): HTMLCanvasElement {
  const context = newContext(size), random = randomFrom("tilework"), cells = 8, cell = size / cells;
  context.fillStyle = "#1c5a8c";
  context.fillRect(0, 0, size, size);
  const star = (x: number, y: number, reach: number, points: number, colour: string): void => {
    context.fillStyle = colour;
    context.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const angle = (i / points) * Math.PI, away = i % 2 ? reach * 0.52 : reach;
      context.lineTo(x + Math.cos(angle) * away, y + Math.sin(angle) * away);
    }
    context.fill();
  };
  for (let row = 0; row < cells; row++) {
    for (let column = 0; column < cells; column++) {
      const x = (column + 0.5) * cell, y = (row + 0.5) * cell, isStar = (row + column) % 2 === 0;
      context.fillStyle = isStar ? "#1f6b9e" : `hsl(${184 + random() * 10} 52% ${40 + random() * 6}%)`;
      context.fillRect(x - cell / 2, y - cell / 2, cell, cell);
      star(x, y, cell * 0.46, 8, isStar ? "#e9eee8" : "#164a7c");
      star(x, y, cell * 0.31, 8, isStar ? "#1b5f97" : "#3aa3a5");
      star(x, y, cell * 0.13, 8, isStar ? "#d9b65a" : "#eef1ea");
    }
  }
  // Single tiles were replaced over the years.
  for (let i = 0; i < 40; i++) {
    context.fillStyle = `rgba(${random() < 0.5 ? "255,255,255" : "10,30,60"},${0.05 + random() * 0.08})`;
    context.fillRect(Math.floor(random() * cells * 2) * cell / 2, Math.floor(random() * cells * 2) * cell / 2, cell / 2, cell / 2);
  }
  context.strokeStyle = "rgba(12,40,70,0.55)";
  context.lineWidth = Math.max(1, size / 512);
  for (let i = 0; i < cells * 2; i++) {
    context.beginPath();
    context.moveTo((i * cell) / 2, 0); context.lineTo((i * cell) / 2, size);
    context.moveTo(0, (i * cell) / 2); context.lineTo(size, (i * cell) / 2);
    context.stroke();
  }
  return context.canvas;
}

export interface StoneSet { material(skin: Skin): MeshStandardMaterial; all: readonly MeshStandardMaterial[]; setNight(amount: number): void }

/** Sheets of a roof glow from the sky by day and from the lamps under them at night. */
const SKYLIGHT = new Color("#f4f3ea"), DAY_GLOW = 0.42;
const GOLD_GLOW = 0.22;
/** Landmarks are lit from below at night. */
const FLOODLIGHT = new Color("#ffcb8e"), WINDOW_LIGHT = new Color("#ffc67d");

export function createStones(quality: "high" | "low", tiles: MeshStandardMaterial): StoneSet {
  const size = quality === "high" ? 1024 : 512, anisotropy = quality === "high" ? 8 : 4;
  const stone = (kind: StoneSkin): MeshStandardMaterial => {
    const { colour, normals } = paint(kind, size);
    const toTexture = (canvas: HTMLCanvasElement, isColour: boolean): Texture => {
      const texture = new CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = RepeatWrapping;
      if (isColour) texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = anisotropy;
      texture.repeat.set(1 / STONES[kind].size, 1 / STONES[kind].size);
      return texture;
    };
    const map = toTexture(colour, true);
    return new MeshStandardMaterial({ map, normalMap: toTexture(normals, false), vertexColors: true, roughness: 0.93, emissive: FLOODLIGHT, emissiveMap: map, emissiveIntensity: 0 });
  };
  const ceramic = new CanvasTexture(paintTilework(size / 2));
  ceramic.wrapS = ceramic.wrapT = RepeatWrapping;
  ceramic.colorSpace = SRGBColorSpace;
  ceramic.anisotropy = anisotropy;
  ceramic.repeat.set(1 / TILEWORK_M, 1 / TILEWORK_M);
  const ashlar = stone("ashlar"), house = ashlar.clone();
  house.emissive.set(0);
  // Dressed stone has no picture, so this brings it to the lightness of the painted stones.
  const trim = new MeshStandardMaterial({ color: "#d6d3cc", vertexColors: true, roughness: 0.85, emissive: FLOODLIGHT, emissiveIntensity: 0 });
  const materials: Record<Skin, MeshStandardMaterial> = {
    ashlar, house, rough: stone("rough"), rampart: stone("rampart"),
    trim, far: trim.clone(),
    metal: new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
    glass: new MeshStandardMaterial({ color: "#3d4c55", roughness: 0.16, metalness: 0.65 }),
    lit: new MeshStandardMaterial({ color: "#4a565c", roughness: 0.2, metalness: 0.5, emissive: WINDOW_LIGHT, emissiveIntensity: 0 }),
    room: new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive: WINDOW_LIGHT, emissiveIntensity: 0.05 }),
    sheet: new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, transparent: true, opacity: 0.8, side: DoubleSide, depthWrite: false, emissive: SKYLIGHT.clone(), emissiveIntensity: DAY_GLOW }),
    tiles,
    tilework: new MeshStandardMaterial({ map: ceramic, vertexColors: true, roughness: 0.42, emissive: FLOODLIGHT, emissiveMap: ceramic, emissiveIntensity: 0 }),
    // Gilded plates. A little of their own light keeps the gold warm where the sky behind the viewer is dark.
    gold: new MeshStandardMaterial({ color: "#d9a02b", vertexColors: true, metalness: 0.82, roughness: 0.34, emissive: new Color("#8a5a10"), emissiveIntensity: GOLD_GLOW }),
  };
  // The pictures of the sawn stones warm the light that falls on them. From far away there is no picture, so the light itself is warmer.
  materials.far.emissive.multiply(new Color(1.12, 0.9, 0.62));
  return {
    material: (skin) => materials[skin],
    all: Object.values(materials).filter((material) => material !== tiles),
    setNight: (amount) => {
      for (const kind of ["ashlar", "rough", "rampart"] as const) materials[kind].emissiveIntensity = amount * 0.15;
      materials.trim.emissiveIntensity = materials.far.emissiveIntensity = amount * 0.09;
      materials.tilework.emissiveIntensity = amount * 0.2;
      materials.gold.emissiveIntensity = GOLD_GLOW + amount * 0.45;
      materials.lit.emissiveIntensity = amount * 1.25;
      materials.room.emissiveIntensity = 0.05 + amount * 0.4;
      materials.sheet.emissive.lerpColors(SKYLIGHT, WINDOW_LIGHT, amount);
      materials.sheet.emissiveIntensity = DAY_GLOW + (0.1 - DAY_GLOW) * amount;
    },
  };
}
