import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import { randomFrom } from "../data/random";

export type Paint = (context: CanvasRenderingContext2D, size: number, random: () => number) => void;

/** `isRead`: its pixels are read back later, which is slow from a canvas on the graphics card. */
export function newContext(width: number, height = width, isRead = false): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: isRead });
  if (!context) throw new Error("Canvas drawing is not available");
  return context;
}

/** Draws at every wrapped position too, so that the texture repeats without a seam. */
export function wrapped(size: number, x: number, y: number, reach: number, draw: (x: number, y: number) => void): void {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      if (x + dx > -reach && x + dx < size + reach && y + dy > -reach && y + dy < size + reach) draw(x + dx, y + dy);
    }
  }
}

export function speckle(context: CanvasRenderingContext2D, size: number, random: () => number, count: number, colours: readonly string[], largest: number): void {
  for (let i = 0; i < count; i++) {
    context.fillStyle = colours[Math.floor(random() * colours.length)];
    const grain = Math.max(1, random() * largest);
    context.fillRect(random() * size, random() * size, grain, grain);
  }
}

export function repeating(name: string, size: number, paint: Paint, anisotropy = 8): CanvasTexture {
  const context = newContext(size);
  paint(context, size, randomFrom(name));
  const texture = new CanvasTexture(context.canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** Fresh tar over old asphalt: patches, cracks and grit. One tile covers 14 m. */
export const paintAsphalt: Paint = (context, size, random) => {
  context.fillStyle = "#6d6b68";
  context.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) {
    const x = random() * size, y = random() * size, reach = size * (0.03 + random() * 0.12);
    const shade = context.createRadialGradient(0, 0, 0, 0, 0, reach);
    const tone = random() > 0.5 ? "255,250,240" : "20,20,24";
    shade.addColorStop(0, `rgba(${tone},0.07)`);
    shade.addColorStop(1, `rgba(${tone},0)`);
    wrapped(size, x, y, reach, (px, py) => {
      context.save();
      context.translate(px, py);
      context.fillStyle = shade;
      context.fillRect(-reach, -reach, reach * 2, reach * 2);
      context.restore();
    });
  }
  speckle(context, size, random, size * 60, ["rgba(255,255,255,0.10)", "rgba(0,0,0,0.12)", "rgba(190,180,160,0.10)"], size / 420);
  context.strokeStyle = "rgba(25,25,28,0.5)";
  context.lineWidth = size / 900;
  for (let i = 0; i < 9; i++) {
    let x = random() * size, y = random() * size, angle = random() * 6.28;
    context.beginPath();
    context.moveTo(x, y);
    for (let step = 0; step < 22; step++) {
      angle += (random() - 0.5) * 1.1;
      x += Math.cos(angle) * size * 0.012;
      y += Math.sin(angle) * size * 0.012;
      context.lineTo(x, y);
    }
    context.stroke();
  }
};

/** Small concrete pavers in grey and sand. One tile covers 3 m. */
export const paintPavers: Paint = (context, size, random) => {
  context.fillStyle = "#8b8271";
  context.fillRect(0, 0, size, size);
  const across = 30, down = 15, wide = size / across, tall = size / down;
  for (let row = 0; row < down; row++) {
    for (let column = 0; column < across; column++) {
      const isSand = Math.floor(row / 3) % 5 === 2;
      context.fillStyle = `hsl(${36 + random() * 6} ${isSand ? 26 : 12}% ${(isSand ? 62 : 66) + random() * 9}%)`;
      const shift = row % 2 ? wide / 2 : 0;
      wrapped(size, column * wide + shift, row * tall, wide, (x, y) => context.fillRect(x + 0.7, y + 0.7, wide - 1.4, tall - 1.4));
    }
  }
  speckle(context, size, random, size * 6, ["rgba(60,50,40,0.10)", "rgba(255,255,255,0.10)"], size / 200);
};

/** Large slabs of Jerusalem stone, as on Ben Yehuda Street. One tile covers 6 m. */
export const paintSlabs: Paint = (context, size, random) => {
  context.fillStyle = "#a3957b";
  context.fillRect(0, 0, size, size);
  const rows = 12, tall = size / rows;
  for (let row = 0; row < rows; row++) {
    const start = random() * size;
    for (let x = 0; x < size - 1;) {
      let wide = tall * (0.9 + random() * 1.3);
      if (size - x - wide < tall * 0.7) wide = size - x;
      context.fillStyle = `hsl(${36 + random() * 7} ${20 + random() * 12}% ${70 + random() * 11}%)`;
      const at = (start + x) % size;
      wrapped(size, at, row * tall, size, (px, py) => context.fillRect(px + 1, py + 1, wide - 2, tall - 2));
      x += wide;
    }
  }
  speckle(context, size, random, size * 5, ["rgba(90,70,45,0.09)", "rgba(255,250,235,0.12)"], size / 130);
};

/** Kerb stones, 2 m long: plain, red-white (no stopping) and blue-white (paid parking), one row each. */
/** One pair of colours for each use of a kerb, in the order of KerbPaint. */
export const KERB_PAINTS = [["#c2bcae", "#b9b3a5"], ["#a83a2c", "#dedacf"], ["#33689f", "#c4beb0"], ["#a83a2c", "#d6ae2b"], ["#2a2a2b", "#dedacf"]] as const;

export const paintKerbs: Paint = (context, size, random) => {
  const row = size / KERB_PAINTS.length;
  KERB_PAINTS.forEach((pair, kind) => pair.forEach((colour, half) => {
    context.fillStyle = colour;
    context.fillRect(half * size * 0.5, kind * row, size / 2, row);
    context.fillStyle = "rgba(60,55,50,0.5)";
    context.fillRect(half * size * 0.5, kind * row, size / 160, row);
  }));
  speckle(context, size, random, size * 9, ["rgba(120,115,105,0.45)", "rgba(60,55,50,0.16)", "rgba(255,255,255,0.12)"], size / 60);
};
