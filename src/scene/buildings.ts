import { BufferAttribute, Group, Mesh, type Intersection, type Material, type Object3D, type Raycaster } from "three";
import type { Building } from "../data/cityData";
import { addBuilding, Sheet, ShopSheet, type BuildingSheets } from "./buildingMesh";
import type { GroundFloor } from "./groundFloor";
import { stoneColour, wallKind, type Rgb } from "./stoneAge";
import type { FacadeSet } from "./stoneFacade";

export type { Rgb };

export interface BuildingLayer {
  group: Group;
  /** Colours every building for a layer; null brings back the natural stone and red roofs. */
  paint(colourOf: ((index: number) => Rgb) | null): void;
  pick(raycaster: Raycaster): { index: number; distance: number } | null;
}

const BLOCK_M = 420;
const WHITE: Rgb = [1, 1, 1];
/** What stays in memory of a sheet once its mesh is made. */
interface Part { mesh: Mesh; material: Material; shade: Float32Array; owner: Uint32Array }

/** Builds the meshes. On its own, so that nothing holds on to the growing lists afterwards: they are larger than the meshes. */
function buildParts(buildings: readonly Building[], groundFloor: GroundFloor, facades: FacadeSet, quality: "high" | "low", isReplaced: (index: number) => boolean): Part[] {
  const wallCount = facades.walls.length;
  const materials: readonly Material[] = [...facades.walls, facades.flatRoof, facades.redTileRoof, facades.plain];
  // Shops are few and small, so one mesh of glass and one of signs serve the whole city and save draw calls.
  const blocks = new Map<string, Sheet[]>(), signs = new Sheet(), shopfront = new ShopSheet();
  buildings.forEach((building, index) => {
    if (isReplaced(index)) return;
    const key = `${Math.floor(building.centre.x / BLOCK_M)}/${Math.floor(building.centre.z / BLOCK_M)}`;
    const block = blocks.get(key) ?? materials.map(() => new Sheet());
    blocks.set(key, block);
    const [flatRoof, redTileRoof, plain] = block.slice(wallCount);
    const sheets: BuildingSheets = { wall: block[wallKind(building)], flatRoof, redTileRoof, plain, signs, shopfront };
    addBuilding(sheets, building, index, groundFloor.stretches[index], quality === "high");
  });
  const partOf = (sheet: Sheet, material: Material): Part[] => {
    if (sheet.isEmpty) return [];
    const mesh = new Mesh(sheet.toGeometry(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    // So that the windows of each house go dark in an order of their own.
    if (facades.walls.some((wall) => wall === material)) mesh.geometry.setAttribute("house", new BufferAttribute(Float32Array.from(sheet.owner), 1));
    return [{ mesh, material, shade: Float32Array.from(sheet.shade), owner: Uint32Array.from(sheet.owner) }];
  };
  return [...[...blocks.values()].flatMap((block) => block.flatMap((sheet, number) => partOf(sheet, materials[number]))), ...partOf(signs, facades.signs), ...partOf(shopfront, facades.shopfront)];
}

/** `isReplaced`: buildings that a landmark model stands in for. They keep their index and their card. */
export function createBuildings(
  buildings: readonly Building[], groundFloor: GroundFloor, facades: FacadeSet, quality: "high" | "low", isReplaced: (index: number) => boolean = () => false,
): BuildingLayer {
  const group = new Group(), parts = buildParts(buildings, groundFloor, facades, quality, isReplaced);
  group.add(...parts.map(({ mesh }) => mesh));
  const stone = buildings.map(stoneColour);
  const ownerOf = new Map<Object3D, Uint32Array>(parts.map(({ mesh, owner }) => [mesh, owner]));

  const isOwn = (material: Material): boolean => material === facades.shopfront || material === facades.signs;
  const paint: BuildingLayer["paint"] = (colourOf) => {
    const colours = colourOf ? buildings.map((_, index) => colourOf(index)) : stone;
    for (const { mesh, shade: shades, owner: owners, material } of parts) {
      // Red tiles, shops and signs would tint the colours of a layer, so they turn plain while one is shown.
      mesh.material = !colourOf ? material : material === facades.redTileRoof ? facades.flatRoof : isOwn(material) ? facades.plain : material;
      const attribute = mesh.geometry.getAttribute("color") as BufferAttribute;
      const values = attribute.array as Float32Array;
      owners.forEach((owner, vertex) => {
        const shade = shades[vertex], colour = !colourOf && isOwn(material) ? WHITE : colours[owner];
        for (let channel = 0; channel < 3; channel++) values[vertex * 3 + channel] = colour[channel] * shade;
      });
      attribute.needsUpdate = true;
    }
  };
  paint(null);

  const pick: BuildingLayer["pick"] = (raycaster) => {
    const hit: Intersection | undefined = raycaster.intersectObject(group, true)[0];
    const owners = hit && ownerOf.get(hit.object);
    return owners && hit.face ? { index: owners[hit.face.a], distance: hit.distance } : null;
  };
  return { group, paint, pick };
}
