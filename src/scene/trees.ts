import { BufferAttribute, BufferGeometry, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, MeshStandardMaterial, Vector3 } from "three";
import type { City } from "../data/cityData";
import { createRoofFinder } from "../data/roofs";
import { distanceToLine } from "../data/geometry";
import { randomFrom } from "../data/random";
import { TREE_KINDS, type TreeKind, type TreeMesh } from "../data/treeData";
import { leafTexture, type LeafKind } from "./leafPaint";
import { createScatter, type Placement, type Scatter } from "./scatter";
import type { Surroundings, Wind } from "./surroundings";
import { groundAt } from "./terrain";

interface Species {
  leaf: LeafKind; colours: readonly string[]; bark: string;
  /** How it moves, see Wind. From descriptions of each kind, not measured. */
  wind: Omit<Wind, "height" | "flutter">; flutter: number;
  /** Shares among mapped trees of unknown kind and among trees placed for looks along streets. */
  inParks: number; inStreets: number;
}

/** Trees that sources name in central Jerusalem; docs/trees.md lists them. In summer leaf, also those that are bare in winter. */
const SPECIES: Record<TreeKind, Species> = {
  // The crown hardly moves, but the silver undersides of the leaves flash.
  olive: { leaf: "small", colours: ["#8b9a7a", "#7e8f6d", "#98a486"], bark: "#7b7264", wind: { bend: 0.05, speed: 1.1, stiff: 1.6 }, flutter: 0.075, inParks: 22, inStreets: 10 },
  // The whole column leans and comes back slowly.
  cypress: { leaf: "scales", colours: ["#3c5836", "#456039", "#375133"], bark: "#6d5a48", wind: { bend: 0.42, speed: 0.75, stiff: 1.5 }, flutter: 0.012, inParks: 17, inStreets: 4 },
  // A stiff trunk under a high crown that sways as one, with quicker tips.
  pine: { leaf: "needles", colours: ["#5f7a45", "#6a8349", "#566f40"], bark: "#7a604b", wind: { bend: 0.24, speed: 0.9, stiff: 2.4 }, flutter: 0.03, inParks: 28, inStreets: 5 },
  // Heavy and dense: slow and small.
  carob: { leaf: "broad", colours: ["#40592f", "#4a6334", "#3a522c"], bark: "#6a5c4d", wind: { bend: 0.09, speed: 0.8, stiff: 1.8 }, flutter: 0.022, inParks: 9, inStreets: 17 },
  hackberry: { leaf: "broad", colours: ["#6d8a42", "#7b954c", "#637f3e"], bark: "#8a8174", wind: { bend: 0.2, speed: 1.25, stiff: 1.8 }, flutter: 0.055, inParks: 7, inStreets: 28 },
  // Big leaves that turn over and long outer branches that rise and fall.
  plane: { leaf: "broad", colours: ["#7f9a4c", "#8ea457", "#718d44"], bark: "#a39c8c", wind: { bend: 0.24, speed: 1.05, stiff: 1.8 }, flutter: 0.085, inParks: 6, inStreets: 23 },
  terebinth: { leaf: "small", colours: ["#5f7b3e", "#6b8645", "#557038"], bark: "#6f6253", wind: { bend: 0.14, speed: 1.1, stiff: 1.8 }, flutter: 0.05, inParks: 9, inStreets: 7 },
  cedar: { leaf: "needles", colours: ["#5c7663", "#546e5c"], bark: "#6b5a4a", wind: { bend: 0.16, speed: 0.7, stiff: 2.2 }, flutter: 0.03, inParks: 0, inStreets: 0 },
  // The trunk bows a little; the fronds rattle.
  palm: { leaf: "frond", colours: ["#7d9150", "#879a58"], bark: "#8c7a63", wind: { bend: 0.34, speed: 0.95, stiff: 2.2 }, flutter: 0.11, inParks: 2, inStreets: 6 },
};
/** Streets whose trees a source names. */
const AVENUES: Record<string, TreeKind> = { "אבן עזרא": "cypress", "ז'בוטינסקי": "hackberry", "שדרות בן מימון": "carob" };
const AVENUE_M = 11;

interface Crown { middle: Vector3; wide: number; tall: number; top: number }

function crownOf(cards: Float32Array): Crown {
  let low = Infinity, top = 0, wide = 0;
  for (let i = 0; i < cards.length; i += 3) {
    low = Math.min(low, cards[i + 1]);
    top = Math.max(top, cards[i + 1]);
    wide = Math.max(wide, Math.hypot(cards[i], cards[i + 2]));
  }
  return { middle: new Vector3(0, (low + top) / 2, 0), wide, tall: (top - low) / 2, top };
}

/** Leafy cards whose light falls as if on one round crown. `every` keeps each n-th card, larger, for the middle distance. */
function leafGeometry(cards: Float32Array, { middle, wide, tall }: Crown, every: number): BufferGeometry {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], colour: number[] = [], index: number[] = [], grow = Math.sqrt(every) * (every > 1 ? 1.12 : 1);
  for (let at = 0; at < cards.length; at += 12 * every) {
    const centre = [0, 1, 2].map((axis) => (cards[at + axis] + cards[at + 3 + axis] + cards[at + 6 + axis] + cards[at + 9 + axis]) / 4), start = position.length / 3;
    for (let corner = 0; corner < 4; corner++) {
      const [x, y, z] = centre.map((value, axis) => value + (cards[at + corner * 3 + axis] - value) * grow);
      const light = new Vector3(x / wide, (y - middle.y) / tall + 0.3, z / wide), out = Math.min(1, light.length());
      light.normalize();
      position.push(x, y, z);
      normal.push(light.x, light.y, light.z);
      uv.push(corner === 1 || corner === 2 ? 1 : 0, corner > 1 ? 1 : 0);
      // Deep inside the crown it is dark.
      const shade = (0.42 + 0.58 * out ** 1.6) * (0.66 + 0.34 * (light.y * 0.5 + 0.5));
      colour.push(shade, shade, shade);
    }
    index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new Float32BufferAttribute(colour, 3));
  geometry.setIndex(index);
  return geometry;
}

function barkGeometry({ bark, index, trunkIndex }: TreeMesh, isTrunkOnly: boolean): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(bark, 3));
  geometry.setIndex(new BufferAttribute(isTrunkOnly ? index.slice(0, trunkIndex) : index, 1));
  geometry.computeVertexNormals();
  return geometry;
}

/** A lumpy ball for trees far away. */
function farCrown({ middle, wide, tall }: Crown, detail: 0 | 1): BufferGeometry {
  const geometry = new IcosahedronGeometry(1, detail), random = randomFrom("far crown"), position = geometry.getAttribute("position");
  const colour: number[] = [], bumps = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i), key = `${x.toFixed(2)}/${y.toFixed(2)}/${z.toFixed(2)}`;
    const bump = bumps.get(key) ?? 0.74 + random() * 0.28;
    bumps.set(key, bump);
    position.setXYZ(i, x * wide * bump, middle.y + y * tall * bump, z * wide * bump);
    // As dark as the leafy crowns nearer by, which are dark inside.
    const shade = (0.29 + 0.2 * (y * 0.5 + 0.5)) * (0.9 + (bump - 0.82));
    colour.push(shade, shade, shade);
  }
  geometry.computeVertexNormals();
  geometry.setAttribute("color", new Float32BufferAttribute(colour, 3));
  return geometry;
}

/** Chooses a kind for every tree. The mapped trees have real places but no kind; street trees are placed for looks. */
function plantAll(city: City, cypresses: readonly { x: number; z: number }[]): Record<TreeKind, Placement[]> {
  const placed = Object.fromEntries(TREE_KINDS.map((kind): [TreeKind, Placement[]] => [kind, []])) as Record<TreeKind, Placement[]>;
  const avenues = city.lines.flatMap(({ name, line }) => (name && AVENUES[name] ? [{ kind: AVENUES[name], line }] : []));
  const put = (kind: TreeKind, x: number, z: number, scale: number, random: () => number): void => {
    const { colours } = SPECIES[kind];
    placed[kind].push({ x, y: groundAt(city.terrain, x, z), z, turn: random() * Math.PI * 2, scale, colour: colours[Math.floor(random() * colours.length)] });
  };
  const plant = (points: Float32Array, isStreet: boolean): void => {
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i], z = points[i + 1], random = randomFrom(`tree ${x}/${z}`);
      let luck = random() * TREE_KINDS.reduce((sum, kind) => sum + SPECIES[kind][isStreet ? "inStreets" : "inParks"], 0);
      const guess = TREE_KINDS.find((kind) => (luck -= SPECIES[kind][isStreet ? "inStreets" : "inParks"]) < 0) ?? "pine";
      const kind = avenues.find(({ line }) => distanceToLine(line, x, z) < AVENUE_M)?.kind ?? guess;
      put(kind, x, z, (isStreet ? 0.6 : 0.62) + random() * (isStreet ? 0.3 : 0.45), random);
    }
  };
  plant(city.trees, false);
  plant(city.street.streetTrees, true);
  // Three Himalayan cedars stand in front of the Jewish Agency since 1931. Their exact places in the yard are a guess.
  const agency = city.buildings.find(({ name }) => name === "הסוכנות היהודית"), roofAt = createRoofFinder(city.buildings);
  if (agency) {
    const random = randomFrom("cedars");
    for (const [dx, dz] of [[8, -6], [16, -2], [12, 6]]) {
      const x = agency.centre.x + dx + 14, z = agency.centre.z + dz - 6;
      if (roofAt(x, z, 2) === null) put("cedar", x, z, 0.95 + random() * 0.15, random);
    }
  }
  // Cypresses whose places belong to a landmark.
  for (const { x, z } of cypresses) put("cypress", x, z, 0.8, randomFrom(`cypress ${x}/${z}`));
  return placed;
}

export function createTrees(city: City, surroundings: Surroundings, quality: "high" | "low", cypresses: readonly { x: number; z: number }[] = []): readonly Scatter[] {
  const placed = plantAll(city, cypresses), isHigh = quality === "high", near = isHigh ? 62 : 26, middle = isHigh ? 190 : 85, far = isHigh ? 1900 : 900;
  const mass = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  surroundings.apply(mass, { matte: true });
  const textures = new Map<LeafKind, ReturnType<typeof leafTexture>>();
  return TREE_KINDS.flatMap((kind) => {
    const { leaf, bark, wind, flutter } = SPECIES[kind], mesh = city.treeMeshes[kind], crown = crownOf(mesh.cards), places = placed[kind];
    if (places.length === 0) return [];
    const map = textures.get(leaf) ?? leafTexture(leaf);
    textures.set(leaf, map);
    const leaves = new MeshStandardMaterial({ map, alphaTest: 0.42, vertexColors: true, roughness: 0.88, side: DoubleSide });
    const wood = new MeshStandardMaterial({ color: bark, roughness: 1 });
    surroundings.apply(leaves, { matte: true, wind: { ...wind, height: crown.top, flutter } });
    surroundings.apply(wood, { wind: { ...wind, height: crown.top, flutter: 0 } });
    const thin = kind === "palm" || kind === "cypress" ? 2 : 3;
    return [
      createScatter(places, [
        { geometry: leafGeometry(mesh.cards, crown, 1), material: leaves, reachM: near, castShadow: true },
        { geometry: leafGeometry(mesh.cards, crown, thin), material: leaves, reachM: middle, castShadow: true },
        { geometry: farCrown(crown, 1), material: mass, reachM: middle * 2.3 },
        { geometry: farCrown(crown, 0), material: mass, reachM: far },
      ]),
      createScatter(places.map(({ colour: _, ...rest }) => rest), [
        { geometry: barkGeometry(mesh, false), material: wood, reachM: near, castShadow: true }, { geometry: barkGeometry(mesh, true), material: wood, reachM: middle * 1.6, castShadow: true },
      ]),
    ];
  });
}
