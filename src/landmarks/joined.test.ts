import { BoxGeometry, Float32BufferAttribute, MeshStandardMaterial, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { joinSkins } from "./joined";
import type { Skin } from "./mason";

const SKINS: readonly Skin[] = ["gold", "ashlar", "lit", "trim", "tiles", "metal", "tilework", "glass", "rampart", "rough"];
const built = (skins: readonly Skin[]): Map<Skin, BufferGeometry> => new Map(skins.map((skin, i) => {
  const box = new BoxGeometry(1, 1, 1).translate(i * 10, 0, 0);
  box.clearGroups();
  return [skin, box.setAttribute("color", new Float32BufferAttribute(new Float32Array(72).fill(0.5), 3))];
}));
/** Which material draws each skin. The boxes stand ten metres apart, so the place of a corner tells its skin. */
const seen = (skins: readonly Skin[], isFar: boolean): Record<string, string[]> => {
  const { mesh, dress, setFar } = joinSkins(built(skins)), names: Record<string, Set<string>> = {}, { geometry } = mesh;
  dress((skin) => Object.assign(new MeshStandardMaterial(), { name: skin }));
  setFar(isFar);
  for (const { start, count, materialIndex } of geometry.groups) for (let i = start; i < start + count; i++) {
    const own = skins[Math.round(geometry.getAttribute("position").getX(geometry.getIndex()?.getX(i) ?? 0) / 10)];
    (names[own] ??= new Set()).add([mesh.material].flat()[materialIndex ?? 0].name);
  }
  return Object.fromEntries(Object.entries(names).map(([skin, found]) => [skin, [...found]]));
};

describe("a landmark in one mesh", () => {
  it("draws every part in its own material from near", () => {
    expect(seen(SKINS, false)).toEqual(Object.fromEntries(SKINS.map((skin) => [skin, [skin]])));
  });

  it("draws the plain parts together from far away, and keeps gold, tiles, ceramics and lit windows", () => {
    const plain: readonly Skin[] = ["ashlar", "rough", "trim", "metal", "glass"];
    expect(seen(SKINS, true)).toEqual(Object.fromEntries(SKINS.map((skin) => [skin, [plain.includes(skin) ? "far" : skin]])));
    expect(seen(["gold", "tiles"], true)).toEqual({ gold: ["gold"], tiles: ["tiles"] });
  });

  it("keeps the glass apart in the colour of a layer, also from far away, and goes back after it", () => {
    const { mesh: { geometry }, dress, setFar } = joinSkins(built(SKINS)), material = new MeshStandardMaterial();
    setFar(true);
    const pieces = geometry.groups.length;
    dress(() => material, true);
    expect(geometry.groups).toHaveLength(SKINS.length);
    setFar(true);
    expect(geometry.groups).toHaveLength(SKINS.length);
    dress(() => material);
    expect(geometry.groups).toHaveLength(pieces);
  });

  it("draws glass dark in the plain stone of far away", () => {
    const { geometry } = joinSkins(built(["ashlar", "glass"])).mesh, colour = geometry.getAttribute("color");
    expect(colour.getX(0)).toBe(0.5);
    expect(colour.getX(colour.count - 1)).toBeLessThan(0.1);
  });

  it("lets floodlights show the stone only, not metal or glass", () => {
    const { geometry } = joinSkins(built(SKINS)).mesh, glowing = new Set<Skin>();
    for (let i = 0; i < geometry.getAttribute("position").count; i++) if (geometry.getAttribute("lamplit").getX(i) > 0) glowing.add(SKINS[Math.round(geometry.getAttribute("position").getX(i) / 10)]);
    expect([...glowing].sort()).toEqual(["ashlar", "rough", "trim"]);
  });
});
