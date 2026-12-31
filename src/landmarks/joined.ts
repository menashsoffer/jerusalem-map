import { BufferAttribute, BufferGeometry, Mesh, type Material } from "three";
import type { Skin } from "./mason";

/** What looks the same from far away when it is drawn in plain dressed stone with its own tint. The rest keeps its material. */
const PLAIN: readonly Skin[] = ["ashlar", "rough", "trim", "metal", "glass"];
/** The floodlights show stone. Metal and glass stay dark at night, from near and from far. */
const LAMPLIT: readonly Skin[] = ["ashlar", "rough", "trim"];
/** Glass has no tint of its own, and its material does not read one. From far away it is a dark spot. */
const DARK_GLASS = [0.045, 0.07, 0.085] as const;

export interface JoinedMesh {
  mesh: Mesh<BufferGeometry, Material | Material[]>;
  /** Gives every part its material, near and far. In the flat colour of a layer (`isPainted`) the parts stay apart, so that the windows keep their glass. */
  dress(materialOf: (skin: Skin) => Material, isPainted?: boolean): void;
  /** From far away the plain parts are drawn at once: one draw call instead of one per material. */
  setFar(isFar: boolean): void;
}

/** One mesh out of all the materials of a landmark. The buffers are held once and serve both distances. */
export function joinSkins(built: ReadonlyMap<Skin, BufferGeometry>): JoinedMesh {
  const skins = [...built.keys()].sort((a, b) => Number(PLAIN.includes(b)) - Number(PLAIN.includes(a)));
  const parts = skins.flatMap((skin) => { const part = built.get(skin); return part ? [{ skin, part }] : []; });
  const count = (name: string): number => parts.reduce((sum, { part }) => sum + part.getAttribute(name).array.length, 0);
  const geometry = new BufferGeometry(), near: { start: number; count: number; materialIndex: number }[] = [];
  for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3]] as const) {
    const all = new Float32Array(count(name));
    let at = 0;
    for (const { skin, part } of parts) {
      const { array } = part.getAttribute(name);
      all.set(array, at);
      if (name === "color" && skin === "glass") for (let i = 0; i < array.length; i++) all[at + i] = DARK_GLASS[i % 3];
      at += array.length;
    }
    geometry.setAttribute(name, new BufferAttribute(all, size));
  }
  const lamplit = new Uint8Array(count("position") / 3);
  const index: number[] = [];
  let first = 0;
  parts.forEach(({ skin, part }, materialIndex) => {
    const own = part.getIndex()?.array ?? [], start = index.length;
    if (LAMPLIT.includes(skin)) lamplit.fill(1, first, first + part.getAttribute("position").count);
    for (const corner of own) index.push(corner + first);
    near.push({ start, count: own.length, materialIndex });
    first += part.getAttribute("position").count;
    part.dispose();
  });
  geometry.setAttribute("lamplit", new BufferAttribute(lamplit, 1));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  const plain = near.filter((_, i) => PLAIN.includes(skins[i]));
  const far = [...(plain.length > 0 ? [{ start: 0, count: plain.reduce((sum, part) => sum + part.count, 0), materialIndex: skins.length }] : []), ...near.slice(plain.length)];
  geometry.groups = near;
  let isAway = false, isInColour = false;
  const regroup = (): void => { geometry.groups = isAway && !isInColour ? far : near; };
  const mesh = new Mesh<BufferGeometry, Material | Material[]>(geometry, []);
  return {
    mesh,
    // The last material is the one of the plain parts from far away.
    dress: (materialOf, isPainted = false) => {
      mesh.material = [...skins.map(materialOf), materialOf("far")];
      isInColour = isPainted;
      regroup();
    },
    setFar: (isFar) => { isAway = isFar; regroup(); },
  };
}
