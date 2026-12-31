import { Group, Mesh, type BufferGeometry } from "three";
import type { City } from "../data/cityData";
import { Mason, type Placing } from "../landmarks/mason";
import type { StoneSet } from "../landmarks/stones";
import { groundAt } from "../scene/terrain";
import { drawAlley, VAULT_STEPS, type Alley } from "./alleys";
import { drawShapes } from "./draw";
import { domesOf } from "./roofs";

const CITY_PLACE: Placing = { x: 0, y: 0, z: 0, along: [1, 0], side: 1 };
/** Domes are drawn block by block, so that those out of sight are skipped. */
const BLOCK_M = 240;
const steady = (): number => 0.5;

function addTo(group: Group, mason: Mason, stones: StoneSet, change?: (geometry: BufferGeometry) => void): void {
  for (const [skin, geometry] of mason.build()) {
    change?.(geometry);
    const mesh = new Mesh(geometry, stones.material(skin));
    mesh.castShadow = skin === "ashlar" || skin === "house" || skin === "sheet";
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

/** The stone domes on the houses of the Old City. None where the wall of the city runs over the roof: `isStone` knows. */
export function createDomes(city: City, isReplaced: (index: number) => boolean, isStone: (x: number, z: number, margin: number) => boolean, stones: StoneSet): Group {
  const group = new Group(), blocks = new Map<string, Mason>();
  city.buildings.forEach((building, index) => {
    const domes = isReplaced(index) ? null : domesOf(building);
    if (!domes) return;
    const { x, z, along: [ax, az] } = domes.stand;
    const shapes = domes.shapes.filter((shape) => shape.kind !== "turned" || !isStone(x + ax * shape.middle[0] - az * shape.middle[1], z + az * shape.middle[0] + ax * shape.middle[1], shape.profile[0][0]));
    const key = `${Math.floor(building.centre.x / BLOCK_M)}/${Math.floor(building.centre.z / BLOCK_M)}`, mason = blocks.get(key) ?? new Mason(CITY_PLACE, 4, steady);
    blocks.set(key, mason);
    // Lamps light landmarks at night, not the roofs of houses.
    drawShapes(mason, shapes, domes.stand, ({ skin }) => (skin === "ashlar" ? "house" : skin));
  });
  for (const mason of blocks.values()) addTo(group, mason, stones);
  return group;
}

/** Shops, awnings and arches of the market streets. Everything follows the slope of the street. */
export function createAlleys(city: City, alleys: readonly Alley[], stones: StoneSet, quality: "high" | "low"): Group {
  const group = new Group();
  if (alleys.length === 0) return group;
  const mason = new Mason(CITY_PLACE, VAULT_STEPS[quality], steady);
  for (const alley of alleys) drawAlley(mason, alley, quality);
  addTo(group, mason, stones, (geometry) => {
    const { position } = geometry.attributes;
    for (let i = 0; i < position.count; i++) position.setY(i, position.getY(i) + groundAt(city.terrain, position.getX(i), position.getZ(i)));
    geometry.computeBoundingSphere();
  });
  return group;
}
