import type { MeshStandardMaterial } from "three";
import type { Building, City } from "../data/cityData";
import { isInside } from "../data/geometry";
import { randomFrom } from "../data/random";
import { Model } from "./parts";
import { createScatter, type Placement, type Scatter } from "./scatter";

const WHITE = { colour: "#e9e7e1", shine: 0.45 }, STEEL = { colour: "#7d8285", shine: 0.4 };

const heater = () => new Model()
  .box(-0.55, 1.35, 0, 0.56, 0.56, 1.5, WHITE).box(-0.55, 0, -0.5, 0.06, 1.4, 0.06, STEEL).box(-0.55, 0, 0.5, 0.06, 1.4, 0.06, STEEL)
  .profile([[-0.4, 1.3], [1.05, 0.12], [1.05, 0.22], [-0.4, 1.4]], 1.75, 0, { colour: "#16202c", shine: 0.88 }).build();
const farHeater = () => new Model().box(-0.4, 1.1, 0, 0.6, 0.7, 1.5, WHITE).box(0.35, 0.5, 0, 1.2, 0.12, 1.7, { colour: "#16202c", shine: 0.6 }).build();
const stairHead = () => new Model().box(0, 0, 0, 1, 2.4, 1, { colour: "#ddd3bd", tint: 1 }).box(0, 2.4, 0, 1.06, 0.12, 1.06, { colour: "#cfc9bc" }).box(0.5, 0, 0, 0.02, 2, 0.3, { colour: "#5a6468", shine: 0.4 }).build();
const coolers = () => new Model().box(0, 0.15, 0, 0.9, 1, 1, { colour: "#d6d7d3", shine: 0.35 }).box(0, 1.15, 0, 0.7, 0.05, 0.7, { colour: "#3c4145" }).build();
const antenna = () => new Model().pole(0, 0, 0, 2.6, 0.03, 0.02, STEEL, 5).box(0, 2.2, 0, 1.1, 0.03, 0.03, STEEL).box(0.3, 2.2, 0, 0.03, 0.03, 0.6, STEEL).box(-0.1, 2.2, 0, 0.03, 0.03, 0.8, STEEL).build();

/** Half the diagonal of what stands on a roof, in metres. */
const ROOM = { stairHead: 2.5, machine: 1.4 };

/** Water heaters, stair heads and machines on flat roofs: the first thing one notices from above. Placed for looks. */
export function createRoofDetails(city: City, material: MeshStandardMaterial, quality: "high" | "low", isUnderDome: (building: Building, x: number, z: number, room: number) => boolean = () => false): readonly Scatter[] {
  const heaters: Placement[] = [], stairHeads: Placement[] = [], machines: Placement[] = [], antennas: Placement[] = [];
  for (const building of city.buildings) {
    if (building.hip || building.areaM2 < 90 || building.holes.length > 0 || building.name) continue;
    const random = randomFrom(`boilers ${building.id}`), { ring, centre } = building, y = building.ground + building.height;
    const turn = Math.atan2(ring[3] - ring[1], ring[2] - ring[0]), canStand = isInside(ring, centre.x, centre.z) && !isUnderDome(building, centre.x, centre.z, ROOM.stairHead);
    if (building.areaM2 > 130 && building.floors > 2 && canStand) stairHeads.push({ x: centre.x, y, z: centre.z, turn, scale: 1 });
    const somewhere = (): { x: number; z: number } | null => {
      const corner = Math.floor(random() * (ring.length / 2)) * 2, share = 0.25 + random() * 0.45;
      const x = centre.x + (ring[corner] - centre.x) * share, z = centre.z + (ring[corner + 1] - centre.z) * share;
      return isInside(ring, x, z) && !isUnderDome(building, x, z, ROOM.machine) ? { x, z } : null;
    };
    const isLarge = building.areaM2 > 900;
    for (let i = 0; i < Math.min(10, Math.round(building.areaM2 / 70)); i++) {
      const spot = somewhere();
      // Collectors face south, which is +z here.
      if (spot) (isLarge && i % 2 ? machines : heaters).push({ ...spot, y, turn: isLarge && i % 2 ? turn : Math.PI / 2 + (random() - 0.5) * 0.15, scale: isLarge && i % 2 ? 1.2 + random() : 1 });
    }
    const spot = random() < 0.4 ? somewhere() : null;
    if (spot) antennas.push({ ...spot, y, turn: random() * 6 });
  }
  const far = quality === "high" ? 1300 : 600;
  const scatter = (placements: readonly Placement[], model: () => ReturnType<typeof heater>, reachM: number): Scatter =>
    createScatter(placements, [{ geometry: model(), material, reachM, castShadow: true }]);
  return [
    createScatter(heaters, [{ geometry: heater(), material, reachM: far * 0.22, castShadow: true }, { geometry: farHeater(), material, reachM: far }]), scatter(machines, coolers, far), scatter(antennas, antenna, far * 0.3),
    scatter(stairHeads.map((item) => ({ ...item, scale: undefined })), () => stairHead().scale(3.6, 1, 3.2), far * 1.6),
  ];
}
