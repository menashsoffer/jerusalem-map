import { newContext } from "./paintKit";

export const BAYS = 4;
export const STOREYS = 4;
export const BAY_M = 3;
export const STOREY_M = 3.2;

type Random = () => number;

/** The pictures that together describe one wall: its colour, what is lit at night, how far things stand out, and what is glass. */
export interface Sheet {
  colour: CanvasRenderingContext2D; glow: CanvasRenderingContext2D; relief: CanvasRenderingContext2D; glass: CanvasRenderingContext2D;
  toX: number; toY: number; size: number;
}

export function newSheet(size: number, widthM: number, heightM: number): Sheet {
  const sheet = { colour: newContext(size), glow: newContext(size), relief: newContext(size, size, true), glass: newContext(size), toX: size / widthM, toY: size / heightM, size };
  for (const [context, fill] of [[sheet.glow, "#000"], [sheet.relief, "#808080"], [sheet.glass, "rgb(0,235,0)"]] as const) {
    context.fillStyle = fill;
    context.fillRect(0, 0, size, size);
  }
  return sheet;
}

const grey = (level: number): string => `rgb(${level},${level},${level})`;

export type Dressing = "rough" | "chiselled" | "sawn";
/** How each way of dressing the stone looks: courses and blocks in metres, colours in HSL, and how far single blocks stand out. */
const DRESSINGS: Record<Dressing, { course: number; blocks: readonly [number, number]; joint: number; mortar: string; mortarRelief: number; light: readonly [number, number]; rich: number; relief: readonly [number, number]; grains: number; grain: number }> = {
  // Rock-faced blocks of old walls, no two alike.
  rough: { course: 0.267, blocks: [0.26, 0.62], joint: 1.6, mortar: "#a89a7c", mortarRelief: 92, light: [76, 13], rich: 33, relief: [134, 42], grains: 34, grain: 0.004 },
  // Hand-chiselled blocks with a smooth margin around a dotted middle.
  chiselled: { course: 0.32, blocks: [0.42, 0.66], joint: 1.2, mortar: "#b5a888", mortarRelief: 104, light: [77, 8], rich: 30, relief: [128, 14], grains: 14, grain: 0.002 },
  // Machine-sawn cladding of the last decades.
  sawn: { course: 0.4, blocks: [0.8, 0.8], joint: 0.8, mortar: "#c3b799", mortarRelief: 128, light: [80, 4], rich: 31, relief: [134, 4], grains: 10, grain: 0.0012 },
};

/** Courses of Jerusalem stone in one of three dressings. */
export function paintStone({ colour, relief, size, toX, toY }: Sheet, random: Random, dressing: Dressing): void {
  const { course: courseM, blocks, joint, mortar, mortarRelief, light: lights, rich, relief: heights, grains, grain: largest } = DRESSINGS[dressing], isSawn = dressing === "sawn";
  colour.fillStyle = mortar;
  colour.fillRect(0, 0, size, size);
  relief.fillStyle = grey(mortarRelief);
  relief.fillRect(0, 0, size, size);
  const courses = Math.round(size / (courseM * toY)), course = size / courses;
  for (let row = 0; row < courses; row++) {
    const y = row * course;
    let x = isSawn ? (row % 2 ? -0.4 * toX : 0) : -random() * 0.4 * toX;
    while (x < size) {
      const width = (blocks[0] + random() * (blocks[1] - blocks[0])) * toX;
      const light = lights[0] + (random() - 0.5) * lights[1], hue = 35 + random() * 6;
      colour.fillStyle = `hsl(${hue} ${rich + random() * 10}% ${light}%)`;
      colour.fillRect(x + joint / 2, y + joint / 2, width - joint, course - joint);
      const out = heights[0] + random() * heights[1];
      relief.fillStyle = grey(out);
      relief.fillRect(x + joint / 2, y + joint / 2, width - joint, course - joint);
      if (dressing === "chiselled") {
        const edge = 0.028 * toX;
        for (let px = x + joint + edge; px < x + width - edge; px += size / 340) for (let py = y + joint + edge; py < y + course - edge; py += size / 340) {
          relief.fillStyle = random() < 0.5 ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.2)";
          relief.fillRect(px + random(), py + random(), size / 700, size / 700);
        }
        colour.strokeStyle = "rgba(255,248,228,0.25)";
        colour.lineWidth = edge;
        colour.strokeRect(x + joint + edge / 2, y + joint + edge / 2, width - joint * 2 - edge, course - joint * 2 - edge);
      } else if (dressing === "rough") {
        // The middle of a rock-faced block bulges and catches the light on its upper edge.
        colour.fillStyle = "rgba(255,246,222,0.16)";
        colour.fillRect(x + joint, y + joint, width - joint * 2, course * 0.18);
        colour.fillStyle = "rgba(70,52,30,0.14)";
        colour.fillRect(x + joint, y + course * 0.82, width - joint * 2, course * 0.18 - joint);
        relief.fillStyle = "rgba(255,255,255,0.2)";
        relief.fillRect(x + width * 0.18, y + course * 0.22, width * 0.64, course * 0.5);
      }
      x += width;
    }
  }
  for (let i = 0; i < size * grains; i++) {
    const x = random() * size, y = random() * size, grain = 1 + random() * size * largest, up = random() > 0.5;
    relief.fillStyle = up ? "rgba(255,255,255,0.13)" : "rgba(0,0,0,0.13)";
    relief.fillRect(x, y, grain, grain);
    colour.fillStyle = up ? "rgba(255,250,235,0.10)" : "rgba(95,75,45,0.09)";
    colour.fillRect(x, y, grain, grain);
  }
}

interface Opening { left: number; sill: number; wide: number; tall: number; isArched?: boolean; isDoor?: boolean }

function paintWindow(sheet: Sheet, bottom: number, { left, sill, wide, tall, isArched = false, isDoor = false }: Opening, random: Random): void {
  const { colour, glow, relief, glass, toX, toY } = sheet;
  const x = left * toX, y = bottom - (sill + tall) * toY, w = wide * toX, h = tall * toY, frame = 0.12 * toX;
  const outline = (context: CanvasRenderingContext2D, grow: number): void => {
    context.beginPath();
    if (isArched) {
      context.moveTo(x - grow, y + h);
      context.lineTo(x - grow, y + w / 2);
      context.arc(x + w / 2, y + w / 2, w / 2 + grow, Math.PI, 0);
      context.lineTo(x + w + grow, y + h);
    } else {
      context.rect(x - grow, y - grow, w + grow * 2, h + grow);
    }
    context.fill();
  };
  // Rain leaves darker streaks under a sill.
  const streak = colour.createLinearGradient(0, y + h, 0, y + h + 1.1 * toY);
  streak.addColorStop(0, "rgba(80,62,40,0.22)");
  streak.addColorStop(1, "rgba(80,62,40,0)");
  colour.fillStyle = streak;
  colour.fillRect(x - frame * 0.5, y + h, w + frame, 1.1 * toY);
  colour.fillStyle = "#ddd2b8";
  relief.fillStyle = grey(178);
  outline(colour, frame);
  outline(relief, frame);
  if (!isDoor) {
    colour.fillRect(x - frame * 1.4, y + h, w + frame * 2.8, 0.1 * toY);
    relief.fillStyle = grey(225);
    relief.fillRect(x - frame * 1.4, y + h, w + frame * 2.8, 0.1 * toY);
  }
  relief.fillStyle = grey(26);
  outline(relief, 0);
  const pane = colour.createLinearGradient(0, y, 0, y + h);
  pane.addColorStop(0, "#2b363d");
  pane.addColorStop(0.25, "#53646e");
  pane.addColorStop(1, "#6d7f88");
  colour.fillStyle = pane;
  outline(colour, 0);
  glass.fillStyle = "rgb(0,22,190)";
  outline(glass, 0);
  const shutter = isArched ? 1 : random(), inner = 0.05 * toX;
  if (shutter < 0.5) {
    const closed = h * (shutter < 0.12 ? 1 : 0.15 + random() * 0.6);
    colour.fillStyle = ["#d3cfc4", "#c8c6bf", "#9aa9a4", "#c0b397"][Math.floor(random() * 4)];
    colour.fillRect(x + inner, y, w - inner * 2, closed);
    glass.fillStyle = "rgb(0,170,0)";
    glass.fillRect(x, y, w, closed);
    relief.fillStyle = grey(70);
    relief.fillRect(x + inner, y, w - inner * 2, closed);
    for (let line = 0; line < closed; line += 0.075 * toY) {
      colour.fillStyle = "rgba(0,0,0,0.16)";
      colour.fillRect(x + inner, y + line, w - inner * 2, Math.max(1, 0.018 * toY));
    }
  } else if (random() < 0.5) {
    colour.fillStyle = "rgba(226,220,205,0.62)";
    const curtain = w * (0.18 + random() * 0.2);
    colour.fillRect(x + inner, y + inner, curtain, h - inner);
    colour.fillRect(x + w - inner - curtain * 0.8, y + inner, curtain * 0.8, h - inner);
  }
  if (random() < 0.4 && shutter > 0.2) {
    const warm = glow.createLinearGradient(0, y, 0, y + h), light = 52 + random() * 22, hue = random() < 0.2 ? 205 : 30 + random() * 14;
    warm.addColorStop(0, `hsl(${hue} 78% ${light}%)`);
    warm.addColorStop(1, `hsl(${hue} 74% ${light * 0.55}%)`);
    glow.fillStyle = warm;
    outline(glow, 0);
    if (shutter < 0.5) { glow.fillStyle = "rgba(0,0,0,0.85)"; glow.fillRect(x, y, w, h * 0.4); }
  }
  colour.fillStyle = isArched ? "#5a6f66" : "#e6e3da";
  const bar = Math.max(1.5, 0.05 * toX);
  for (const context of [colour, glow]) {
    if (context === glow) glow.fillStyle = "rgba(0,0,0,0.7)";
    context.fillRect(x + w / 2 - bar / 2, isArched ? y + 2 : y, bar, h);
    if (isArched) context.fillRect(x, y + w / 2, w, bar);
    context.fillRect(x, y + h - bar, w, bar);
    if (!isArched) { context.fillRect(x, y, bar, h); context.fillRect(x + w - bar, y, bar, h); }
  }
  colour.fillStyle = "rgba(20,16,12,0.45)";
  if (!isArched) colour.fillRect(x, y, w, 0.09 * toY);
}

const LEAVES = ["#3f5f55", "#4a6b7c", "#6c7f6a", "#35505f"];
const LEAF_M = 0.46;

/** Two iron leaves that stand open beside a window, as on the old houses. */
function paintLeaves({ colour, relief, glass, toX, toY }: Sheet, bottom: number, { left, sill, wide, tall }: Opening, paint: string): void {
  const y = bottom - (sill + tall) * toY, w = LEAF_M * toX, h = tall * toY;
  for (const x of [(left - LEAF_M - 0.02) * toX, (left + wide + 0.02) * toX]) {
    colour.fillStyle = "rgba(50,38,24,0.35)";
    colour.fillRect(x + 0.03 * toX, y + 0.04 * toY, w, h);
    colour.fillStyle = paint;
    colour.fillRect(x, y, w, h);
    relief.fillStyle = grey(205);
    relief.fillRect(x, y, w, h);
    glass.fillStyle = "rgb(0,150,40)";
    glass.fillRect(x, y, w, h);
    colour.fillStyle = "rgba(0,0,0,0.25)";
    for (let line = 0.1 * toY; line < h - 0.06 * toY; line += 0.085 * toY) colour.fillRect(x + w * 0.12, y + line, w * 0.76, Math.max(1, 0.02 * toY));
  }
}

/** Seven kinds of front, numbered in stoneAge.ts. Balcony doors stand where `balconyAt` says, so that the solid balconies meet them. */
const FRONTS: readonly { stone: Dressing; balconies: readonly number[]; hasLeaves?: boolean; window: Omit<Opening, "left"> }[] = [
  { stone: "rough", balconies: [], window: { sill: 0.95, wide: 1.2, tall: 1.45 } },
  { stone: "chiselled", balconies: [1, 3], window: { sill: 0.95, wide: 1.15, tall: 1.4 } },
  { stone: "sawn", balconies: [2], window: { sill: 0.95, wide: 1.7, tall: 1.3 } },
  { stone: "sawn", balconies: [0], window: { sill: 0.5, wide: 1.35, tall: 1.95 } },
  { stone: "rough", balconies: [], window: { sill: 0.85, wide: 1.05, tall: 1.95, isArched: true } },
  { stone: "chiselled", balconies: [2], hasLeaves: true, window: { sill: 0.8, wide: 0.95, tall: 1.7 } },
  { stone: "sawn", balconies: [], window: { sill: 0.7, wide: 2.5, tall: 2.0 } },
];
export const WALL_KINDS = FRONTS.length;

export const balconyAt = (kind: number, bay: number): boolean => FRONTS[kind].balconies.includes(bay % BAYS);
/** Size of the ordinary window of a front, for things that hang on it. */
export const windowOf = (kind: number): { sill: number; wide: number; tall: number; hasRoomBeside: boolean } => ({ ...FRONTS[kind].window, hasRoomBeside: !FRONTS[kind].hasLeaves && FRONTS[kind].window.wide < 1.6 });

export function paintWall(sheet: Sheet, kind: number, random: Random): void {
  const { stone, window, hasLeaves } = FRONTS[kind], leaves = LEAVES[Math.floor(random() * LEAVES.length)];
  paintStone(sheet, random, stone);
  for (let storey = 0; storey < STOREYS; storey++) {
    const bottom = sheet.size - storey * STOREY_M * sheet.toY;
    for (let bay = 0; bay < BAYS; bay++) {
      const opening = balconyAt(kind, bay) ? { left: bay * BAY_M + 0.6, sill: 0.03, wide: 1.8, tall: 2.25, isDoor: true } : { ...window, left: bay * BAY_M + (BAY_M - window.wide) / 2 };
      paintWindow(sheet, bottom, opening, random);
      if (hasLeaves && !balconyAt(kind, bay)) paintLeaves(sheet, bottom, opening, leaves);
    }
  }
}

export function paintRoof({ colour, relief, size }: Sheet, random: Random): void {
  colour.fillStyle = "#cdc9bf";
  colour.fillRect(0, 0, size, size);
  for (let i = 0; i < 420; i++) {
    const x = random() * size, y = random() * size, reach = size * (0.02 + random() * 0.09);
    colour.fillStyle = random() > 0.45 ? "rgba(250,246,238,0.07)" : "rgba(95,85,70,0.06)";
    colour.beginPath();
    colour.arc(x, y, reach, 0, Math.PI * 2);
    colour.fill();
  }
  // Sheets of white roofing felt, laid side by side.
  for (let strip = 0; strip < 12; strip++) {
    colour.fillStyle = "rgba(110,100,85,0.28)";
    colour.fillRect((strip / 12) * size, 0, 1.5, size);
    relief.fillStyle = grey(160);
    relief.fillRect((strip / 12) * size, 0, 3, size);
  }
}

export function paintTiles({ colour, relief, size }: Sheet, random: Random): void {
  const across = 24, down = 16, wide = size / across, tall = size / down;
  for (let row = 0; row < down; row++) {
    for (let column = 0; column < across; column++) {
      const x = column * wide, y = row * tall;
      colour.fillStyle = `hsl(${13 + random() * 9} ${40 + random() * 13}% ${43 + random() * 11}%)`;
      colour.fillRect(x, y, wide + 1, tall + 1);
      const curve = relief.createLinearGradient(x, 0, x + wide, 0);
      curve.addColorStop(0, grey(40));
      curve.addColorStop(0.5, grey(210));
      curve.addColorStop(1, grey(40));
      relief.fillStyle = curve;
      relief.fillRect(x, y, wide + 1, tall + 1);
      colour.fillStyle = "rgba(45,15,8,0.32)";
      colour.fillRect(x, y + tall * 0.86, wide, tall * 0.14);
      colour.fillRect(x, y, 1.5, tall);
    }
  }
}
