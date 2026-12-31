import type { MeshStandardMaterial } from "three";
import type { City } from "../data/cityData";
import type { Spot } from "../data/streetData";
import { randomFrom } from "../data/random";
import { streetModels } from "./models";
import { signModels } from "./signalModels";
import { createScatter, type Placement, type Scatter } from "./scatter";
import { platformShelters, railMasts } from "./lightRail";
import { groundAt } from "./terrain";
import { COLOURS, farCarModel, kindsOf, PARKED, pickByShare, vehicleModels, type VehicleKind } from "./vehicles";

/** Parked cars and street furniture. Positions of stops, benches, bins and taps are mapped; lamps and parked cars are placed for looks. */
export function createProps(city: City, material: MeshStandardMaterial, quality: "high" | "low"): readonly Scatter[] {
  const reach = quality === "high" ? 1 : 0.5, { street, terrain } = city;
  const stand = (spots: readonly Spot[], lift = 0.2): Placement[] => spots.map(({ x, z, turn }) => ({ x, y: groundAt(terrain, x, z) + lift, z, turn }));
  const models = streetModels(), cars = vehicleModels(), farCar = farCarModel(), shares = kindsOf(PARKED);
  const parked = new Map<VehicleKind, Placement[]>(shares.map(([kind]) => [kind, []]));
  for (const { x, z, turn } of street.parked) {
    const random = randomFrom(`parked ${x}/${z}`), kind = pickByShare(shares, random());
    parked.get(kind)?.push({
      x: x + (random() - 0.5) * 0.25, y: groundAt(terrain, x, z) + 0.07, z: z + (random() - 0.5) * 0.25, turn: turn + (random() < 0.1 ? Math.PI : 0) + (random() - 0.5) * 0.05,
      colour: pickByShare(COLOURS, random()),
    });
  }
  const single = (placements: readonly Placement[], model: keyof typeof models, reachM: number): Scatter =>
    createScatter(placements, [{ geometry: models[model], material, reachM: reachM * reach, castShadow: true }]);
  return [
    ...[...parked].filter(([, places]) => places.length > 0).map(([kind, places]) => createScatter(places, [
      { geometry: cars[kind], material, reachM: 85 * reach, castShadow: true }, { geometry: farCar, material, reachM: 240 * reach, castShadow: true }, { geometry: farCar, material, reachM: 1500 * reach },
    ])),
    single(stand(street.lamps.filter(({ low }) => !low)), "lamp", 700),
    single(stand(street.lamps.filter(({ low }) => low)), "lantern", 450),
    single(stand(street.stops), "shelter", 700), single(stand(street.benches), "bench", 260), single(stand(street.bins), "bin", 260),
    single(stand(street.recycling), "recycling", 450), single(stand(street.taps), "tap", 260), single(stand(street.bollards), "bollard", 260),
    single(railMasts(city), "mast", 900), single(platformShelters(city), "platformShelter", 700),
    ...Object.entries(signModels()).map(([kind, geometry]) => createScatter(stand(street.signs.filter((sign) => sign.kind === Number(kind))), [{ geometry, material, reachM: 260 * reach, castShadow: true }])),
  ];
}
