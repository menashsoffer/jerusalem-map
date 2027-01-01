import { DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from "three";
import { randomFrom } from "../data/random";
import { newContext } from "./paintKit";

export type LeafKind = "broad" | "small" | "needles" | "scales" | "frond";
type Pencil = (context: CanvasRenderingContext2D, size: number, random: () => number) => void;

/** Leaves of one shape strewn over a round patch. The colour of the kind of tree is added later, so these are grey. */
const strewn = (amount: number, long: number, wide: number): Pencil => (context, size, random) => {
  for (let i = 0; i < amount; i++) {
    const angle = random() * Math.PI * 2, reach = Math.sqrt(random()) * size * 0.44;
    context.save();
    context.translate(size / 2 + Math.cos(angle) * reach, size / 2 + Math.sin(angle) * reach);
    context.rotate(random() * Math.PI * 2);
    context.fillStyle = `hsl(80 8% ${44 + random() * 50}%)`;
    context.beginPath();
    context.ellipse(0, 0, size * long, size * wide, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
};
/** Thin strokes that fan out from several twigs. */
const tufts = (amount: number, long: number, thick: number): Pencil => (context, size, random) => {
  context.lineWidth = size * thick;
  for (let tuft = 0; tuft < amount; tuft++) {
    const angle = random() * Math.PI * 2, reach = Math.sqrt(random()) * size * 0.3, x = size / 2 + Math.cos(angle) * reach, y = size / 2 + Math.sin(angle) * reach;
    for (let i = 0; i < 26; i++) {
      const out = random() * Math.PI * 2, far = size * long * (0.6 + random() * 0.6);
      context.strokeStyle = `hsl(85 9% ${42 + random() * 52}%)`;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + Math.cos(out) * far, y + Math.sin(out) * far);
      context.stroke();
    }
  }
};
/** A fan of narrow blades over the whole card, for the three cards that make one palm frond. */
const blades: Pencil = (context, size, random) => {
  for (let i = 0; i < 22; i++) {
    const x = ((i + 0.5) / 22) * size;
    context.strokeStyle = `hsl(80 8% ${56 + random() * 40}%)`;
    context.lineWidth = size * 0.034;
    context.beginPath();
    context.moveTo(size / 2 + (x - size / 2) * 0.92, 0);
    context.lineTo(x, size);
    context.stroke();
  }
};
const PENCILS: Record<LeafKind, Pencil> = { broad: strewn(210, 0.047, 0.03), small: strewn(330, 0.038, 0.013), needles: tufts(16, 0.17, 0.012), scales: tufts(26, 0.1, 0.022), frond: blades };

export function leafTexture(kind: LeafKind): DataTexture {
  const size = 128, context = newContext(size, size, true);
  PENCILS[kind](context, size, randomFrom(`leaves ${kind}`));
  const { data } = context.getImageData(0, 0, size, size);
  // Clear texels keep a leaf colour, or dark rims would show when the picture is made smaller.
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 128) data.set([200, 205, 190], i);
  const texture = new DataTexture(new Uint8Array(data), size, size);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
