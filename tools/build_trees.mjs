/**
 * Builds public/data/trees.json: a small mesh for each kind of tree in Jerusalem.
 * Usage: node tools/build_trees.mjs <folder of the @dgreenheck/ez-tree package> public/data
 *
 * Trunks and branches come from EZ-Tree by Daniel Greenheck (MIT, see THIRD-PARTY.md). Only its generator runs, here and once;
 * none of its code or textures is part of the page. Cypress and palm are built below. Sizes: docs/trees.md.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "vite";

const [ezTree, target] = process.argv.slice(2);
const temporary = mkdtempSync(join(process.cwd(), "node_modules", ".trees-"));
await build({
  configFile: false, publicDir: false, logLevel: "error",
  build: { ssr: resolve(ezTree, "src/lib/tree.js"), outDir: temporary, rolldownOptions: { external: ["three"], output: { entryFileNames: "tree.mjs" } } },
  plugins: [{
    name: "no pictures", enforce: "pre",
    resolveId: (id) => (id.endsWith("/textures") ? "\0textures" : null),
    load: (id) => (id === "\0textures" ? "export const getBarkTexture = () => null, getLeafTexture = () => null;" : null),
  }],
});
const { Tree } = await import(pathToFileURL(join(temporary, "tree.mjs")).href);
rmSync(temporary, { recursive: true });

/** height and wide: metres of a grown tree. up: angle of the branches from the trunk. bare: share of the trunk without branches. */
const BRANCHED = {
  olive: { seed: 41, height: 5.6, wide: 6.2, up: [48, 42], bare: 0.42, kids: [6, 4], trunk: 1.35, twist: 0.16, lift: 0.004, leaf: 0.95, cards: 5 },
  carob: { seed: 7, height: 7, wide: 8.4, up: [58, 48], bare: 0.35, kids: [7, 4], trunk: 1.1, twist: 0.09, lift: 0.002, leaf: 1.25, cards: 6 },
  hackberry: { seed: 23, height: 10, wide: 8.4, up: [44, 40], bare: 0.36, kids: [7, 4], trunk: 0.85, twist: 0.05, lift: 0.012, leaf: 1.35, cards: 6 },
  plane: { seed: 5, height: 13, wide: 9.6, up: [50, 44], bare: 0.3, kids: [8, 4], trunk: 0.95, twist: 0.04, lift: 0.014, leaf: 1.6, cards: 6 },
  terebinth: { seed: 77, height: 7.6, wide: 8.6, up: [62, 46], bare: 0.34, kids: [6, 4], trunk: 1.0, twist: 0.1, lift: 0.003, leaf: 1.2, cards: 5 },
  pine: { seed: 19, height: 13, wide: 7.6, up: [66, 44], bare: 0.5, kids: [8, 3], trunk: 0.7, twist: 0.05, lift: 0.016, leaf: 1.35, cards: 6 },
};

const pack = (values, Kind) => Buffer.from(new Kind(values).buffer).toString("base64");
const centimetres = (values) => values.map((value) => Math.round(value * 100));
function random(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** A leafy card: four corners around a middle, facing somewhere. */
function card([x, y, z], size, next, facing) {
  const [fx, fy, fz] = facing ?? [next() - 0.5, next() - 0.2, next() - 0.5], long = Math.hypot(fx, fy, fz) || 1, n = [fx / long, fy / long, fz / long];
  const flat = Math.hypot(n[0], n[2]) || 1, side = [n[2] / flat, 0, -n[0] / flat];
  const up = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]], half = size / 2;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [0, 1, 2].map((axis) => [x, y, z][axis] + side[axis] * a * half + up[axis] * b * half));
}

function branched({ seed, height, wide, up, bare, kids, trunk, twist, lift, leaf, cards }) {
  const tree = new Tree(), { options } = tree;
  Object.assign(options, { seed, type: "deciduous" });
  Object.assign(options.branch, {
    levels: 2, angle: { 1: up[0], 2: up[1], 3: 0 }, children: { 0: kids[0], 1: kids[1], 2: 0 }, force: { direction: { x: 0, y: 1, z: 0 }, strength: lift },
    gnarliness: { 0: twist * 0.6, 1: twist, 2: twist, 3: 0 }, length: { 0: 22, 1: 15, 2: 8, 3: 0 }, radius: { 0: trunk, 1: 0.62, 2: 0.6, 3: 0 },
    sections: { 0: 5, 1: 4, 2: 2, 3: 0 }, segments: { 0: 7, 1: 4, 2: 3, 3: 3 }, start: { 1: bare, 2: 0.3, 3: 0 }, taper: { 0: 0.55, 1: 0.6, 2: 0.7, 3: 0.7 }, twist: { 0: 0, 1: 0, 2: 0, 3: 0 },
  });
  Object.assign(options.leaves, { count: cards, start: 0.15, size: 1, sizeVariance: 0, angle: 45, billboard: "single" });
  tree.generate();
  const { branches, leaves } = tree, next = random(seed), tops = [];
  for (let i = 0; i < leaves.verts.length; i += 12) tops.push([0, 1, 2].map((axis) => (leaves.verts[i + axis] + leaves.verts[i + 3 + axis] + leaves.verts[i + 6 + axis] + leaves.verts[i + 9 + axis]) / 4));
  const high = Math.max(...tops.map(([, y]) => y)), out = tops.map(([x, , z]) => Math.hypot(x, z)).sort((a, b) => a - b)[Math.floor(tops.length * 0.96)];
  const tall = (height - leaf * 0.35) / high, broad = (wide / 2 - leaf * 0.35) / out;
  const fit = (values) => values.map((value, i) => value * (i % 3 === 1 ? tall : broad));
  // The trunk keeps its own thickness: only branches are stretched sideways to the width of the crown.
  const trunkCorners = 6 * 8, bark = fit(branches.verts).map((value, i) => (i < trunkCorners * 3 && i % 3 !== 1 ? branches.verts[i] * tall : value));
  return { bark, index: branches.indices, trunkIndex: 5 * 7 * 6, cards: tops.flatMap((at) => card(fit(at), leaf * (0.8 + next() * 0.45), next)) };
}

function tube(points, radii, sides) {
  const bark = [], index = [];
  points.forEach(([x, y, z], row) => {
    for (let i = 0; i <= sides; i++) bark.push(x + Math.cos((i / sides) * Math.PI * 2) * radii[row], y, z + Math.sin((i / sides) * Math.PI * 2) * radii[row]);
    if (row === 0) return;
    for (let i = 0; i < sides; i++) {
      const at = (row - 1) * (sides + 1) + i, above = at + sides + 1;
      index.push(at, above, at + 1, at + 1, above, above + 1);
    }
  });
  return { bark, index, trunkIndex: index.length };
}

function cypress() {
  const next = random(3), cards = [], height = 13;
  for (let i = 0; i < 150; i++) {
    const share = i / 150, y = 0.9 + share * (height - 1.4), reach = 1.05 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + share * 0.86)), 0.7) * (0.72 + next() * 0.3), angle = i * 2.39996;
    cards.push(...card([Math.cos(angle) * reach, y, Math.sin(angle) * reach], 1.25 - share * 0.45, next, [Math.cos(angle) + next() * 0.5 - 0.25, 0.15, Math.sin(angle) + next() * 0.5 - 0.25]));
  }
  return { ...tube([[0, 0, 0], [0, 6, 0], [0, 12, 0]], [0.2, 0.13, 0.03], 6), cards };
}

/** A Himalayan cedar: long level branches in layers that get shorter towards the top. */
function cedar() {
  const next = random(9), cards = [], height = 17, parts = tube([[0, 0, 0], [0, 6, 0], [0, 12, 0], [0, 16.5, 0]], [0.42, 0.3, 0.15, 0.03], 7);
  for (let i = 0; i < 46; i++) {
    const share = i / 46, y = 2.6 + share * (height - 3.4), reach = 5.4 * (1 - share * 0.9), angle = i * 2.39996, dx = Math.cos(angle), dz = Math.sin(angle);
    const arm = tube([[0, 0, 0], [0, reach * 0.9, 0]], [0.09 * (1.2 - share), 0.02], 3), start = parts.bark.length / 3;
    for (let at = 0; at < arm.bark.length; at += 3) {
      const [across, along, up] = arm.bark.slice(at, at + 3);
      parts.bark.push(dx * along - dz * across, y - along * 0.06 + up, dz * along + dx * across);
    }
    parts.index.push(...arm.index.map((corner) => corner + start));
    for (let step = 1; step <= 5; step++) {
      const out = (reach * step) / 5;
      cards.push(...card([dx * out + (next() - 0.5) * 0.8, y - out * 0.09 + 0.05, dz * out + (next() - 0.5) * 0.8], 1.65 - share * 0.6, next, [dx * 0.25 + next() * 0.4 - 0.2, 1, dz * 0.25 + next() * 0.4 - 0.2]));
    }
  }
  return { ...parts, cards };
}

/** Washingtonia: a tall bare trunk and a round head of fronds that bend down. Each frond is three cards in a row. */
function palm() {
  const next = random(12), cards = [], height = 11.5, wide = 0.42;
  for (let i = 0; i < 30; i++) {
    const angle = i * 2.39996, dx = Math.cos(angle), dz = Math.sin(angle), rise = 0.95 - (i / 30) * 1.5, long = 2.3 + next() * 0.4;
    const spine = [0, 1, 2, 3].map((step) => [((step / 3) * long) * Math.cos(rise) * (1 - step * 0.03), (step / 3) * long * Math.sin(rise) - (step / 3) ** 2 * 1.0]);
    for (let step = 0; step < 3; step++) {
      const edge = (at, side) => [dx * spine[at][0] - dz * side * wide * [0.35, 1.5, 1.9, 0.9][at], height + spine[at][1], dz * spine[at][0] + dx * side * wide * [0.35, 1.5, 1.9, 0.9][at]];
      cards.push(...edge(step, -1), ...edge(step, 1), ...edge(step + 1, 1), ...edge(step + 1, -1));
    }
  }
  return { ...tube([[0, 0, 0], [0.05, 0.6, 0], [0.1, 6, 0.05], [0, 11.6, 0]], [0.38, 0.26, 0.2, 0.22], 8), cards };
}

const kinds = { ...Object.fromEntries(Object.entries(BRANCHED).map(([name, shape]) => [name, branched(shape)])), cypress: cypress(), cedar: cedar(), palm: palm() };
const file = join(target, "trees.json");
writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(kinds).map(([name, { bark, index, trunkIndex, cards }]) => {
  console.log(name, "bark", index.length / 3, "cards", cards.length / 12);
  return [name, { bark: pack(centimetres(bark), Int16Array), index: pack(index, Uint16Array), trunkIndex, cards: pack(centimetres(cards), Int16Array) }];
}))));
