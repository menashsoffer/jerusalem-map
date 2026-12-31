/** Meshes of the kinds of trees, written by tools/build_trees.mjs. Metres, standing at 0. */
export const TREE_KINDS = ["olive", "cypress", "pine", "carob", "hackberry", "plane", "terebinth", "cedar", "palm"] as const;
export type TreeKind = (typeof TREE_KINDS)[number];

export interface TreeMesh {
  bark: Float32Array; index: Uint16Array<ArrayBuffer>;
  /** The first corners of `index` are the bare trunk. */
  trunkIndex: number;
  /** Leafy cards, four corners each. */
  cards: Float32Array;
}
export type RawTrees = Record<TreeKind, { bark: string; index: string; trunkIndex: number; cards: string }>;

const bytes = (text: string): ArrayBuffer => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0)).buffer;
const metres = (text: string): Float32Array => Float32Array.from(new Int16Array(bytes(text)), (value) => value / 100);

export const parseTrees = (raw: RawTrees): Record<TreeKind, TreeMesh> => Object.fromEntries(TREE_KINDS.map((kind) => {
  const { bark, index, trunkIndex, cards } = raw[kind];
  return [kind, { bark: metres(bark), index: new Uint16Array(bytes(index)), trunkIndex, cards: metres(cards) }];
})) as Record<TreeKind, TreeMesh>;
