import { CanvasTexture, SRGBColorSpace } from "three";
import { randomFrom } from "../data/random";
import { newContext } from "./paintKit";
import { SHOP_KINDS, SIGNS, type ShopKind } from "./shopKinds";

/** Size of one picture of a shop, in metres of wall. */
export const ROOM_M = { wide: 3.2, tall: 2.9 };
export const ROOM_COLUMNS = 6;
export const ROOM_ROWS = Math.ceil((SHOP_KINDS.length * 2) / ROOM_COLUMNS);

type Random = () => number;
/** Draws in metres: x from the left, y from the floor up. */
interface Board { random: Random; rect(x: number, y: number, wide: number, tall: number, colour: string): void; blob(x: number, y: number, wide: number, tall: number, colour: string): void; line(points: readonly (readonly [number, number])[], thick: number, colour: string): void }

const pick = <T>(random: Random, from: readonly T[]): T => from[Math.floor(random() * from.length)];
const between = (random: Random, low: number, high: number): number => low + random() * (high - low);

function boardOn(context: CanvasRenderingContext2D, left: number, top: number, size: number, random: Random): Board {
  const sx = size / ROOM_M.wide, sy = size / ROOM_M.tall, bottom = top + size;
  return {
    random,
    rect: (x, y, wide, tall, colour) => { context.fillStyle = colour; context.fillRect(left + x * sx, bottom - (y + tall) * sy, wide * sx, tall * sy); },
    blob: (x, y, wide, tall, colour) => {
      context.fillStyle = colour;
      context.beginPath();
      context.ellipse(left + x * sx, bottom - y * sy, (wide / 2) * sx, (tall / 2) * sy, 0, 0, Math.PI * 2);
      context.fill();
    },
    line: (points, thick, colour) => {
      context.strokeStyle = colour;
      context.lineWidth = thick * sx;
      context.beginPath();
      points.forEach(([x, y], i) => (i === 0 ? context.moveTo(left + x * sx, bottom - y * sy) : context.lineTo(left + x * sx, bottom - y * sy)));
      context.stroke();
    },
  };
}

const CLOTHES = ["#e8e2d6", "#2f3950", "#8c3b3d", "#c7a36b", "#5e7263", "#1f2126", "#b9c4cf", "#d9b8a8", "#6b4f63", "#f3efe7"];
const GROCERIES = ["#d8402f", "#f0b429", "#3f8a48", "#2f69a8", "#f4efe2", "#c96b2c", "#8b3f7a", "#e7d25b"];
const LEATHER = ["#6b4427", "#1f1d1c", "#a5713f", "#d8c7a8", "#7b2f2a", "#3b4250"];
const BREADS = ["#c98a45", "#b87333", "#d9a45e", "#a9642c", "#e0b878"];
const PASTELS = ["#f6f3ee", "#cfe4ea", "#f1cfd3", "#d9ecd2", "#fbe9b6", "#b8cfe6"];

/** Boards on a wall, with something on each of them. */
function shelves({ rect }: Board, heights: readonly number[], board: string, put: (y: number, room: number) => void): void {
  heights.forEach((y, i) => {
    put(y + 0.03, (heights[i + 1] ?? y + 0.45) - y - 0.06);
    rect(0, y - 0.02, ROOM_M.wide, 0.05, board);
    rect(0, y - 0.05, ROOM_M.wide, 0.03, "rgba(0,0,0,0.28)");
  });
}
/** A row of upright things standing side by side. */
function row(board: Board, y: number, room: number, wide: readonly [number, number], tall: readonly [number, number], colours: readonly string[], gap = 0): void {
  const { random, rect } = board;
  for (let x = random() * 0.05; x < ROOM_M.wide - 0.05;) {
    const w = between(random, ...wide), h = Math.min(room, between(random, ...tall)), colour = pick(random, colours);
    rect(x, y, w, h, colour);
    rect(x, y, w * 0.2, h, "rgba(255,255,255,0.18)");
    rect(x + w * 0.8, y, w * 0.2, h, "rgba(0,0,0,0.2)");
    x += w + random() * gap;
  }
}
function lampsOver({ blob, line }: Board, xs: readonly number[], y: number, shade: string): void {
  for (const x of xs) {
    line([[x, ROOM_M.tall], [x, y]], 0.012, "#1c1a18");
    blob(x, y, 0.3, 0.2, shade);
    blob(x, y - 0.06, 0.2, 0.1, "#fff3cf");
  }
}

/** What stands at the back of each kind of shop. */
const BACKS: Record<ShopKind, (board: Board) => void> = {
  clothes: (board) => {
    const { rect, line, random } = board;
    rect(0, 0, 3.2, 2.9, "#e4ddd0");
    for (const [rail, tall] of [[1.95, 0.85], [0.98, 0.8]] as const) {
      for (let x = 0.12; x < 3.05; x += between(random, 0.055, 0.11)) {
        const h = tall * between(random, 0.72, 1), colour = pick(random, CLOTHES);
        rect(x, rail - h, 0.1, h, colour);
        rect(x + 0.07, rail - h, 0.03, h, "rgba(0,0,0,0.22)");
      }
      line([[0.05, rail + 0.04], [3.15, rail + 0.04]], 0.03, "#8c8478");
    }
    shelves(board, [2.2], "#cbbd9f", (y, room) => row(board, y, room, [0.28, 0.34], [0.1, 0.3], CLOTHES, 0.12));
  },
  shoes: (board) => {
    board.rect(0, 0, 3.2, 2.9, "#d9cbb2");
    shelves(board, [0.3, 0.72, 1.14, 1.56, 1.98, 2.4], "#b08d5d", (y) => {
      for (let x = 0.1; x < 3; x += 0.3) {
        const colour = pick(board.random, LEATHER);
        for (const step of [0, 0.12]) { board.rect(x + step, y, 0.09, 0.07, colour); board.rect(x + step + 0.05, y, 0.04, 0.13, colour); }
      }
    });
  },
  books: (board) => {
    board.rect(0, 0, 3.2, 2.9, "#5a4330");
    shelves(board, [0.12, 0.5, 0.88, 1.26, 1.64, 2.02, 2.4], "#7a5b3d", (y, room) => row(board, y, room, [0.025, 0.06], [0.2, 0.31], ["#6e2f2a", "#253c5a", "#2d4a3a", "#c7a65c", "#1f1f22", "#8b6a43", "#d9d0bd", "#4a2f4d"], 0.004));
    for (const x of [0, 1.06, 2.12, 3.16]) board.rect(x, 0, 0.05, 2.9, "#6d5035");
  },
  cafe: (board) => {
    const { rect, blob, line, random } = board;
    rect(0, 0, 3.2, 2.9, "#6a4c37");
    rect(0.3, 1.62, 2.6, 0.72, "#22211f");
    for (let column = 0; column < 3; column++) for (let text = 0; text < 5; text++) line([[0.42 + column * 0.86, 2.2 - text * 0.12], [0.42 + column * 0.86 + between(random, 0.3, 0.62), 2.2 - text * 0.12]], 0.025, "rgba(240,235,220,0.75)");
    shelves(board, [1.3], "#9a7650", (y, room) => row(board, y, room, [0.05, 0.09], [0.1, 0.24], ["#d8d2c4", "#3f5b45", "#8c5a2e", "#c9c2b2"], 0.1));
    rect(0, 0, 3.2, 1.02, "#8d653f");
    for (let x = 0; x < 3.2; x += 0.2) rect(x, 0, 0.012, 1.02, "rgba(0,0,0,0.3)");
    rect(0, 1.0, 3.2, 0.06, "#d9d2c3");
    rect(1.9, 1.06, 0.7, 0.42, "#b9bcbe");
    rect(1.95, 1.12, 0.6, 0.12, "#3a3c3e");
    rect(0.35, 1.06, 1.1, 0.36, "rgba(220,235,240,0.6)");
    for (let x = 0.42; x < 1.4; x += 0.14) blob(x, 1.13, 0.12, 0.09, pick(random, BREADS));
    lampsOver(board, [0.55, 1.6, 2.65], 2.45, "#2b2724");
  },
  bakery: (board) => {
    const { rect, blob, random } = board;
    rect(0, 0, 3.2, 2.9, "#e6d3ae");
    shelves(board, [1.2, 1.62, 2.04, 2.46], "#a67c4c", (y) => { for (let x = 0.12; x < 3.1; x += between(random, 0.17, 0.27)) blob(x, y + 0.08, between(random, 0.18, 0.3), between(random, 0.12, 0.2), pick(random, BREADS)); });
    rect(0, 0, 3.2, 1.0, "#cdb48a");
    rect(0.05, 0.45, 3.1, 0.5, "#fbf3df");
    for (const y of [0.52, 0.74]) for (let x = 0.15; x < 3.1; x += 0.13) blob(x, y, 0.12, 0.09, pick(random, [...BREADS, "#6b3a22", "#f3dfb8"]));
    rect(0, 0.96, 3.2, 0.06, "#f1ede3");
  },
  grocery: (board) => {
    board.rect(0, 0, 3.2, 2.9, "#dcd8cd");
    shelves(board, [0.15, 0.52, 0.89, 1.26, 1.63, 2.0, 2.37], "#b9b6ad", (y, room) => row(board, y, room, [0.07, 0.17], [0.14, 0.3], GROCERIES, 0.01));
  },
  jewellery: (board) => {
    const { rect, blob, random } = board;
    rect(0, 0, 3.2, 2.9, "#23283a");
    for (const y of [1.0, 1.55, 2.1]) for (const x of [0.15, 1.18, 2.21]) {
      rect(x, y, 0.84, 0.44, "#efe3c6");
      for (let i = 0; i < 9; i++) blob(x + 0.1 + i * 0.08, y + between(random, 0.1, 0.3), 0.035, 0.05, pick(random, ["#b88a2c", "#8d9299", "#7a2f38", "#d8b45a"]));
    }
    rect(0, 0, 3.2, 0.9, "#3a2f2a");
    rect(0, 0.62, 3.2, 0.26, "#f2ead6");
    for (let x = 0.08; x < 3.15; x += 0.09) blob(x, between(random, 0.67, 0.8), 0.04, 0.04, pick(random, ["#c39a3f", "#9aa0a6"]));
  },
  gifts: (board) => {
    const { rect, blob, random } = board;
    rect(0, 0, 3.2, 2.9, "#cdbf9f");
    shelves(board, [0.35, 0.85, 1.35, 1.85, 2.35], "#8f7146", (y) => {
      for (let x = 0.14; x < 3.05; x += between(random, 0.17, 0.3)) {
        const colour = pick(random, ["#c8ccd0", "#a9adb3", "#c49a3c", "#2f6d9a", "#dfe2e4", "#7f3a2c"]), tall = between(random, 0.12, 0.32);
        rect(x - 0.012, y, 0.024, tall, colour);
        blob(x, y + 0.015, 0.11, 0.035, colour);
        blob(x, y + tall, between(random, 0.05, 0.14), between(random, 0.05, 0.1), colour);
      }
    });
  },
  pharmacy: (board) => {
    board.rect(0, 0, 3.2, 2.9, "#f3f4f1");
    shelves(board, [0.2, 0.56, 0.92, 1.28, 1.64, 2.0], "#dfe3e1", (y, room) => row(board, y, room, [0.06, 0.13], [0.1, 0.26], PASTELS.concat("#5a9a7a", "#2f7fb0"), 0.02));
    board.rect(1.5, 2.4, 0.12, 0.36, "#2f9a5a");
    board.rect(1.38, 2.52, 0.36, 0.12, "#2f9a5a");
  },
  barber: (board) => {
    const { rect, line } = board;
    rect(0, 0, 3.2, 2.9, "#d6d2c8");
    for (const x of [0.2, 1.2, 2.2]) {
      rect(x, 1.1, 0.8, 1.2, "#5b6a72");
      rect(x + 0.04, 1.14, 0.72, 1.12, "#aebfc7");
      line([[x + 0.1, 1.3], [x + 0.6, 2.2]], 0.06, "rgba(255,255,255,0.45)");
      rect(x, 2.34, 0.8, 0.06, "#fff6da");
      rect(x + 0.14, 0.42, 0.5, 0.12, "#23211f");
      rect(x + 0.16, 0.54, 0.46, 0.56, "#2f2b29");
      rect(x + 0.36, 0, 0.06, 0.42, "#9a9ea1");
    }
    rect(0, 0.98, 3.2, 0.06, "#8b6b46");
  },
  home: (board) => {
    const { rect, blob, random } = board;
    rect(0, 0, 3.2, 2.9, "#d3cec2");
    shelves(board, [0.2, 0.66, 1.12, 1.58, 2.04, 2.45], "#9c9484", (y, room) => {
      for (let x = 0.1; x < 3.0;) {
        const w = between(random, 0.16, 0.34), h = Math.min(room, between(random, 0.12, 0.36)), colour = pick(random, ["#b23a30", "#e6e2d6", "#4a5a68", "#c98f3a", "#6f8f7d", "#2a2c30", "#a7b3ba"]);
        if (random() < 0.4) { blob(x + w / 2, y + h / 2, w, h, colour); rect(x + w / 2 - 0.02, y + h * 0.9, 0.04, 0.04, "#222"); } else rect(x, y, w, h, colour);
        x += w + 0.04;
      }
    });
  },
  flowers: (board) => {
    const { rect, blob, random } = board;
    rect(0, 0, 3.2, 2.9, "#b9c4ae");
    for (const y of [1.55, 0.85, 0.2]) for (let x = 0.2; x < 3.1; x += 0.36) {
      const colour = pick(random, ["#d8485a", "#f0c23c", "#e8e4f0", "#b45fb0", "#f08a4a", "#f4b8c8"]);
      rect(x - 0.1, y, 0.2, 0.26, "#5f6b66");
      for (let i = 0; i < 9; i++) blob(x + between(random, -0.16, 0.16), y + between(random, 0.3, 0.52), 0.12, 0.12, i < 4 ? "#4c7340" : colour);
    }
  },
  hall: (board) => {
    const { rect, line } = board;
    rect(0, 0, 3.2, 2.9, "#d8cfba");
    rect(0, 0, 3.2, 1.2, "#bfae8c");
    for (let step = 0; step < 9; step++) rect(1.2 + step * 0.22, step * 0.17, 2, 0.17, step % 2 ? "#a79a80" : "#b8ab90");
    line([[1.15, 1.0], [3.1, 2.5]], 0.05, "#3a342c");
    for (let box = 0; box < 12; box++) rect(0.2 + (box % 3) * 0.27, 1.2 + Math.floor(box / 3) * 0.2, 0.25, 0.18, "#7f8a8c");
  },
};

/** What stands right behind the glass. The rest of the picture stays clear. */
const FRONTS: Record<ShopKind, (board: Board) => void> = {
  clothes: ({ rect, blob, random }) => {
    rect(0, 0, 3.2, 0.28, "#efe9dd");
    for (const x of [0.75, 1.65, 2.55]) {
      const top = pick(random, CLOTHES), below = pick(random, CLOTHES);
      rect(x - 0.02, 0.28, 0.04, 0.3, "#8c8478");
      rect(x - 0.15, 0.45, 0.13, 0.75, below); rect(x + 0.02, 0.45, 0.13, 0.75, below);
      rect(x - 0.2, 1.1, 0.4, 0.62, top); rect(x - 0.27, 1.12, 0.08, 0.56, top); rect(x + 0.19, 1.12, 0.08, 0.56, top);
      rect(x + 0.06, 1.1, 0.14, 0.62, "rgba(0,0,0,0.12)");
      blob(x, 1.88, 0.17, 0.24, "#d8cdbb");
    }
  },
  shoes: ({ rect, random }) => {
    for (const [x, tall] of [[0.35, 0.9], [0.95, 0.6], [1.6, 1.05], [2.2, 0.7], [2.8, 0.95]]) {
      const colour = pick(random, LEATHER);
      rect(x - 0.17, 0, 0.34, tall, "#f1ece1"); rect(x + 0.09, 0, 0.08, tall, "rgba(0,0,0,0.12)");
      rect(x - 0.13, tall, 0.24, 0.09, colour); rect(x + 0.01, tall, 0.1, 0.18, colour);
    }
  },
  books: ({ rect, random }) => {
    rect(0.1, 0, 3, 0.62, "#6d5035"); rect(0.1, 0.58, 3, 0.05, "#8d6a47");
    for (let x = 0.2; x < 2.9; x += 0.3) {
      const colour = pick(random, ["#7b2f2a", "#27485c", "#c9a24a", "#33513d", "#d8cfbd", "#44304f"]);
      if (random() < 0.45) for (let i = 0; i < 5; i++) rect(x, 0.63 + i * 0.05, 0.24, 0.045, pick(random, ["#7b2f2a", "#27485c", "#c9a24a", "#e6dfcf"]));
      else { rect(x, 0.63, 0.2, 0.29, colour); rect(x + 0.04, 0.78, 0.12, 0.02, "#f1e8cf"); }
    }
  },
  cafe: (board) => {
    const { rect, line, blob } = board;
    for (const x of [0.75, 2.4]) {
      rect(x - 0.38, 0.72, 0.76, 0.04, "#5b3f28"); rect(x - 0.025, 0, 0.05, 0.72, "#26221f"); rect(x - 0.2, 0, 0.4, 0.03, "#26221f");
      blob(x - 0.1, 0.8, 0.1, 0.08, "#f1ece2"); rect(x + 0.1, 0.76, 0.05, 0.14, "#8a4a35");
      for (const side of [-1, 1]) { line([[x + side * 0.62, 0], [x + side * 0.58, 0.44], [x + side * 0.7, 0.9]], 0.035, "#3a2a1e"); rect(x + side * 0.55 - 0.18, 0.43, 0.36, 0.04, "#7a5433"); }
    }
    lampsOver(board, [0.75, 2.4], 1.95, "#8a5a2a");
  },
  bakery: ({ rect, blob, random }) => {
    rect(0.05, 0, 3.1, 0.8, "#c9a878"); rect(0.05, 0.76, 3.1, 0.05, "#e9dcc0");
    for (let x = 0.2; x < 3; x += 0.2) blob(x, 0.88, 0.22, 0.14, pick(random, BREADS));
    for (const x of [0.7, 1.7, 2.6]) { rect(x - 0.01, 0.8, 0.02, 0.4, "#999"); rect(x - 0.2, 1.18, 0.4, 0.02, "#ddd"); for (const part of [-0.12, 0, 0.12]) blob(x + part, 1.24, 0.11, 0.09, pick(random, ["#f3dfb8", "#6b3a22", "#d98a9a"])); }
  },
  grocery: ({ rect, blob, random }) => {
    for (let x = 0.1; x < 3; x += 0.52) for (const y of [0.05, 0.42]) {
      const colour = pick(random, ["#d8402f", "#f0a429", "#5a9a3c", "#7b3f6a", "#e7c93b", "#c9562c"]);
      rect(x, y, 0.48, 0.24, "#a57c48"); rect(x, y + 0.1, 0.48, 0.015, "#7d5c33");
      for (let i = 0; i < 14; i++) blob(x + 0.04 + random() * 0.4, y + 0.24 + random() * 0.07, 0.085, 0.085, colour);
    }
  },
  jewellery: ({ rect, blob }) => {
    rect(0, 0, 3.2, 0.82, "#1f2434"); rect(0, 0.8, 3.2, 0.04, "#c9a24a");
    for (const x of [0.35, 0.95, 1.6, 2.25, 2.85]) {
      blob(x, 1.02, 0.24, 0.34, "#ece3d2"); blob(x, 1.22, 0.1, 0.16, "#ece3d2");
      for (const part of [-0.08, -0.04, 0, 0.04, 0.08]) blob(x + part, 1.02 - (0.08 - Math.abs(part)) * 0.9, 0.022, 0.022, "#b88a2c");
      rect(x + 0.18, 0.84, 0.12, 0.05, "#7a2f38");
    }
  },
  gifts: ({ rect, blob, random }) => {
    rect(0.05, 0, 3.1, 0.7, "#8f7146"); rect(0.05, 0.66, 3.1, 0.05, "#e9dfc6");
    for (let x = 0.25; x < 3; x += 0.33) {
      const colour = pick(random, ["#d3d6d9", "#b5b9be", "#c9a24a"]), tall = between(random, 0.22, 0.42);
      rect(x - 0.015, 0.7, 0.03, tall, colour); blob(x, 0.72, 0.15, 0.05, colour); blob(x, 0.7 + tall * 0.55, 0.07, 0.07, colour); blob(x, 0.7 + tall, 0.09, 0.05, colour);
    }
  },
  pharmacy: ({ rect, random }) => {
    for (const x of [0.3, 1.25, 2.2]) {
      const colour = pick(random, ["#bfe0d4", "#f4c9cf", "#cfe0f3"]);
      rect(x, 0.7, 0.72, 1.15, colour); rect(x + 0.08, 1.45, 0.4, 0.06, "#ffffff"); rect(x + 0.08, 1.33, 0.54, 0.03, "#ffffff"); rect(x + 0.28, 0.78, 0.16, 0.42, "#f8f8f6");
    }
    rect(0, 0, 3.2, 0.45, "#e7ebe9");
  },
  barber: ({ rect }) => {
    rect(0, 0.0, 3.2, 1.05, "rgba(200,202,200,0.72)");
    for (let x = 0.1; x < 3.1; x += 0.5) rect(x, 0.95, 0.3, 0.02, "#8a8f91");
    for (let stripe = 0; stripe < 8; stripe++) rect(2.9, 1.2 + stripe * 0.1, 0.12, 0.1, ["#c23b32", "#f3f0ea", "#2f5d9a", "#f3f0ea"][stripe % 4]);
  },
  home: ({ rect, blob, random }) => {
    rect(0.05, 0, 3.1, 0.55, "#b8b0a0");
    for (let x = 0.3; x < 3; x += 0.44) {
      const colour = pick(random, ["#b23a30", "#3f5b6b", "#d9a441", "#e9e4d8", "#5f7f6b"]);
      if (random() < 0.4) { rect(x - 0.012, 0.55, 0.025, 0.42, "#9a8a5a"); blob(x, 1.02, 0.28, 0.2, "#f3dfae"); } else { blob(x, 0.68, 0.3, 0.26, colour); rect(x - 0.17, 0.72, 0.34, 0.03, "rgba(0,0,0,0.3)"); }
    }
  },
  flowers: ({ rect, blob, random }) => {
    for (let x = 0.25; x < 3.1; x += 0.42) {
      const y = random() < 0.5 ? 0 : 0.35, colour = pick(random, ["#d8485a", "#f0c23c", "#f3eef6", "#b45fb0", "#f08a4a"]);
      if (y > 0) rect(x - 0.17, 0, 0.34, 0.35, "#8b6b46");
      rect(x - 0.12, y, 0.24, 0.3, "#4f5b58");
      for (let i = 0; i < 16; i++) blob(x + between(random, -0.2, 0.2), y + between(random, 0.34, 0.72), 0.12, 0.12, i < 7 ? "#4c7340" : colour);
    }
  },
  hall: () => {},
};

const fontOf = (px: number, weight = 700): string => `${weight} ${px}px Assistant, "Arial Hebrew", Arial, sans-serif`;

function finish(context: CanvasRenderingContext2D, anisotropy: number): CanvasTexture {
  const texture = new CanvasTexture(context.canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** One picture that holds the back and the display of every kind of shop, two cells for each. */
export function shopRooms(quality: "high" | "low"): CanvasTexture {
  const cell = quality === "high" ? 384 : 192, context = newContext(cell * ROOM_COLUMNS, cell * ROOM_ROWS);
  SHOP_KINDS.forEach((kind, number) => [BACKS, FRONTS].forEach((painters, layer) => {
    const at = number * 2 + layer, left = (at % ROOM_COLUMNS) * cell, top = Math.floor(at / ROOM_COLUMNS) * cell;
    context.save();
    context.beginPath();
    context.rect(left, top, cell, cell);
    context.clip();
    painters[kind](boardOn(context, left, top, cell, randomFrom(`shop ${kind} ${layer}`)));
    context.restore();
  }));
  return finish(context, 4);
}

const STYLES = [["#7b2f2a", "#f7ead0"], ["#f3efe4", "#27303a"], ["#1f3c50", "#ffffff"], ["#2b2b2d", "#e9c46a"], ["#35563f", "#f4efdf"], ["#e6c46a", "#3b2414"], ["#ffffff", "#a8322a"], ["#5a3f2b", "#f3e3c3"], ["#2f6f8f", "#fdf6e3"], ["#d9d3c4", "#5a2f2a"]] as const;

/** A sign is this many times as wide as it is tall. The words keep to its middle, so that a narrow shop can cut the ends off. */
export const SIGN_SHAPE = 8;
const WORDS_SHARE = 0.47;

/** Every sign over a shop, two to a row. */
export function shopSigns(quality: "high" | "low"): CanvasTexture {
  const tall = quality === "high" ? 64 : 32, wide = tall * SIGN_SHAPE, context = newContext(wide * 2, tall * Math.ceil(SIGNS.length / 2)), random = randomFrom("shop signs");
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.direction = "rtl";
  SIGNS.forEach(({ text }, number) => {
    const left = (number % 2) * wide, top = Math.floor(number / 2) * tall, [ground, letters] = STYLES[(number * 7 + Math.floor(random() * 3)) % STYLES.length];
    context.fillStyle = ground;
    context.fillRect(left, top, wide, tall);
    context.fillStyle = letters;
    context.font = fontOf(tall * 0.66, random() < 0.5 ? 800 : 600);
    context.fillText(text, left + wide / 2, top + tall * 0.54, wide * WORDS_SHARE);
  });
  return finish(context, 8);
}

export const PLATE_COLUMNS = 11;

/** Names of streets, white on blue, in rows of `PLATE_COLUMNS`. */
export function streetNames(names: readonly string[], quality: "high" | "low"): CanvasTexture {
  const tall = quality === "high" ? 64 : 40, wide = Math.round(tall * 2.875), context = newContext(wide * PLATE_COLUMNS, tall * Math.ceil(names.length / PLATE_COLUMNS));
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.direction = "rtl";
  names.forEach((name, number) => {
    const left = (number % PLATE_COLUMNS) * wide, top = Math.floor(number / PLATE_COLUMNS) * tall;
    context.fillStyle = "#1f4f86";
    context.fillRect(left, top, wide, tall);
    context.strokeStyle = "#f4f4f0";
    context.lineWidth = tall / 32;
    context.strokeRect(left + tall / 16, top + tall / 16, wide - tall / 8, tall - tall / 8);
    context.fillStyle = "#ffffff";
    context.font = fontOf(tall / 2);
    context.fillText(name, left + wide / 2, top + tall * 0.54, wide - tall / 3);
  });
  return finish(context, 8);
}
