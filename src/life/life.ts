import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, MeshBasicMaterial, NormalBlending, PlaneGeometry, Points,
  PointsMaterial, Vector3, type Material, type MeshStandardMaterial,
} from "three";
import type { City } from "../data/cityData";
import { randomFrom } from "../data/random";
import { createRoadFinder, createTrackFinder } from "../data/roadFinder";
import { createCabins } from "../scene/cabins";
import { createPlatformFinder } from "../scene/lightRail";
import { personModel, type Figure } from "../scene/models";
import { newContext } from "../scene/paintKit";
import { setPose } from "../scene/scatter";
import { signalModels } from "../scene/signalModels";
import { groundAt } from "../scene/terrain";
import { tramModels } from "../scene/tram";
import { LENGTHS, openBusModel, PLAIN_WHITE, vehicleModels, type VehicleKind } from "../scene/vehicles";
import { CABIN_REACH_M, createBoarding, type Cabin } from "./boarding";
import { figureOf } from "./figures";
import { NO_GUESTS, type Guests } from "./guests";
import { planPlaces } from "./places";
import { createRiders, type Riders } from "./riders";
import { busHalts } from "./busHalts";
import { createSignals, type Signals } from "./signals";
import { createTraffic } from "./traffic";
import { createTrams, isTrackFree, type Trams } from "./trams";
import { createWalkers, touchesTrack } from "./walkers";

export interface Life {
  group: Group;
  step(seconds: number, focus: { x: number; z: number }): void;
  setNight(amount: number): void;
  readonly riders: Riders["counts"];
}

/** What is switched on. What is off is not even built. Riders only come with both of the others. */
export interface Moving { people: boolean; traffic: boolean; riders: boolean }
export const ALL_MOVING: Moving = { people: true, traffic: true, riders: true };

const CLOTHES = ["#2f3a55", "#e8e4da", "#7a2e34", "#39584a", "#9a8a6c", "#1f2126", "#a9b7c4", "#c9a34f", "#5d4a6e", "#d9d6d0"];
const ROAD_M = 0.07;
const PAVEMENT_M = 0.21;
/** Nobody jumps onto a platform: a step takes a moment. */
const STEPS_PER_S = 7;
/** Out of the picture. */
const AWAY = new Matrix4().makeTranslation(1e6, 0, 1e6);
const TRAM_SHADE = new Vector3();
const NO_TRAMS: Trams = { cars: [], trains: [], step: () => undefined };
const NO_SIGNALS: Signals = { step: () => undefined, canCross: () => true };
/** Without riders only the drivers of the buses are drawn. */
const DRIVERS = 16;
/** From the middle of a vehicle to where it stands on the ground. */
const BUS_HALF_M = LENGTHS.bus * 0.29, TRAM_HALF_M = 2;

/** A soft spot of light or shade that lies on the ground. */
function softSpot(paint: (context: CanvasRenderingContext2D, size: number) => void, isLight: boolean, length: number, width: number, forward: number, amount: number): InstancedMesh {
  const context = newContext(64);
  paint(context, 64);
  const material = new MeshBasicMaterial({
    map: new CanvasTexture(context.canvas), transparent: true, depthWrite: false, blending: isLight ? AdditiveBlending : NormalBlending,
    fog: !isLight, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -30,
  });
  const mesh = new InstancedMesh(new PlaneGeometry(length, width).rotateX(-Math.PI / 2).translate(forward, 0, 0), material, amount);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** The soft ring of light around every lit lamp, all in one draw call. */
export function lampHalos(city: City): Points<BufferGeometry, PointsMaterial> {
  const context = newContext(64), fade = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, "rgba(255,226,170,1)");
  fade.addColorStop(0.18, "rgba(255,196,120,0.5)");
  fade.addColorStop(1, "rgba(255,170,90,0)");
  context.fillStyle = fade;
  context.fillRect(0, 0, 64, 64);
  const position = city.street.lamps.flatMap(({ x, z, turn, low }) => {
    const arm = low ? 0 : 1.75;
    return [x + Math.cos(turn) * arm, groundAt(city.terrain, x, z) + (low ? 4.1 : 7.5), z + Math.sin(turn) * arm];
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  return new Points(geometry, new PointsMaterial({ map: new CanvasTexture(context.canvas), size: 3.6, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, toneMapped: false }));
}

/** Everything that moves and is switched on: cars, buses, trams, people and changing traffic lights. All of it is invented, for looks only, except the `guests`. */
export function createLife(city: City, roofAt: (x: number, z: number) => number | null, material: MeshStandardMaterial, glass: Material, quality: "high" | "low", guests: Guests = NO_GUESTS, on: Moving = ALL_MOVING): Life {
  const isHigh = quality === "high", { terrain } = city, group = new Group(), matrix = new Matrix4();
  const isRoad = createRoadFinder(city), isRoadNear = (x: number, z: number): boolean => [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].some(([dx, dz]) => isRoad(x + dx, z + dz));
  const isTrack = createTrackFinder(city), trams = on.traffic ? createTrams(city) : NO_TRAMS, places = planPlaces(city, (x, z) => roofAt(x, z) === null && !isRoadNear(x, z) && !isTrack(x, z));
  // A bus only halts where people can wait for it.
  const served = new Set(places.flatMap(({ kind, stop }) => (kind === "bus" ? [stop] : []))), halts = busHalts(city).filter(({ stop }) => served.has(stop));
  const crossed = new Set<number>(), traffic = createTraffic(city, !on.traffic ? 0 : isHigh ? 170 : 70, crossed, guests, halts);
  // Guests come last, so that their empty places are not drawn.
  const vehicles = [...traffic.vehicles, ...guests.vehicles];
  const add = (geometry: BufferGeometry, amount: number, castShadow = false): InstancedMesh => {
    const mesh = new InstancedMesh(geometry, material, amount);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.castShadow = castShadow;
    group.add(mesh);
    return mesh;
  };

  const signals: Signals = on.traffic ? createSignals(city, traffic, signalModels(), add, (x, z) => roofAt(x, z) === null && !isRoadNear(x, z)) : NO_SIGNALS;
  // Over the tracks people only go while no tram is near, whatever the lights for the cars say.
  const overTracks = new Set(city.street.crossings.flatMap((crossing, i) => (touchesTrack(crossing, isTrack) ? [i] : [])));
  const canCross = (crossing: number): boolean => signals.canCross(crossing) && (!overTracks.has(crossing) || isTrackFree(trams.trains, city.street.crossings[crossing].x, city.street.crossings[crossing].z));
  const walkers = createWalkers(city, { roofAt, isRoad: (x, z) => isRoad(x, z) || isTrack(x, z), isAsphalt: isRoad, canCross }, crossed, !on.people ? 0 : isHigh ? 330 : 120);

  const vehicleMeshes = new Map<VehicleKind, InstancedMesh>();
  for (const [kind, geometry] of Object.entries(vehicleModels()) as [VehicleKind, BufferGeometry][]) {
    const mesh = add(geometry, Math.max(1, vehicles.filter((vehicle) => vehicle.kind === kind).length));
    mesh.count = 0;
    vehicleMeshes.set(kind, mesh);
  }
  // Close by, a bus is drawn with open windows and doors instead.
  const openBus = add(openBusModel(), Math.max(1, vehicles.filter(({ kind }) => kind === "bus").length));
  const white = new Color("#f1f1ee");
  for (let i = 0; i < openBus.instanceMatrix.count; i++) openBus.setColorAt(i, white);
  const placesOf = vehicles.flatMap((vehicle) => {
    const mesh = vehicleMeshes.get(vehicle.kind);
    if (!mesh) return [];
    const slot = mesh.count++;
    mesh.setColorAt(slot, PLAIN_WHITE.has(vehicle.kind) ? white : new Color(vehicle.colour));
    return [{ vehicle, mesh, slot, isBus: vehicle.kind === "bus", half: vehicle.length * 0.29, shade: new Vector3(vehicle.length * 1.16, 1, vehicle.kind === "scooter" ? 1.1 : vehicle.length > 6 ? 3.7 : 2.7) }];
  });
  const busMesh = vehicleMeshes.get("bus"), busPlaces = busMesh?.count ?? 0;
  const boarding = createBoarding(trams.trains, vehicles.map((vehicle) => (vehicle.kind === "bus" ? vehicle : null)), places, on.riders), riders = createRiders(on.riders ? places : [], walkers, isHigh ? { tram: 14, bus: 5 } : { tram: 10, bus: 3 }, (x, z) => isTrackFree(trams.trains, x, z));
  const cabins = createCabins(material, glass, { ...(isHigh ? { people: 420, leaves: 480, panes: 160 } : { people: 180, leaves: 320, panes: 110 }), ...(on.riders ? {} : { people: DRIVERS }) }, new BoxGeometry(1, 1, 1));
  const platformAt = createPlatformFinder(city), lifts = new Float32Array(walkers.people.length).fill(PAVEMENT_M);
  group.add(cabins.group);
  const rolling = Object.entries(tramModels(quality)).map(([kind, geometry]) => {
    const cars = trams.cars.filter((car) => (kind === "pantograph" ? car.hasPantograph : car.kind === kind));
    const mesh = add(geometry, Math.max(1, cars.length));
    // An empty place would stand at the origin of the map.
    mesh.count = cars.length;
    return { cars, mesh };
  });
  const shades = softSpot((context, size) => {
    const fade = context.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size / 2);
    fade.addColorStop(0, "rgba(0,0,0,0.72)");
    fade.addColorStop(0.55, "rgba(0,0,0,0.5)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    context.fillStyle = fade;
    context.fillRect(0, 0, size, size);
  }, false, 1, 1, 0, vehicles.length + trams.cars.length);
  const beams = softSpot((context, size) => {
    const fade = context.createRadialGradient(size * 0.12, size / 2, 0, size * 0.3, size / 2, size * 0.6);
    fade.addColorStop(0, "rgba(255,240,205,0.75)");
    fade.addColorStop(0.4, "rgba(255,236,196,0.28)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    context.fillStyle = fade;
    context.fillRect(0, 0, size, size);
  }, true, 17, 8, 10, vehicles.length);
  group.add(shades, beams);

  // One mesh for each figure that is really there, as large as it has to be.
  const figures = walkers.people.map(({ style }) => figureOf(style)), people = new Map<Figure, InstancedMesh>();
  for (const figure of new Set(figures)) {
    const mesh = add(personModel(figure), figures.filter((other) => other === figure).length);
    mesh.count = 0;
    people.set(figure, mesh);
  }
  const random = randomFrom("clothes");
  const personPlaces = figures.flatMap((figure) => {
    const mesh = people.get(figure);
    if (!mesh) return [];
    const slot = mesh.count++;
    mesh.setColorAt(slot, new Color(CLOTHES[Math.floor(random() * CLOTHES.length)]));
    return [{ mesh, slot }];
  });

  const heightAt = (x: number, z: number): number => groundAt(terrain, x, z);

  const carPose = ({ x, z, turn }: { x: number; z: number; turn: number }, lift: number, half: number, into: Matrix4): Matrix4 => {
    const cx = Math.cos(turn) * half, cz = Math.sin(turn) * half, front = heightAt(x + cx, z + cz), back = heightAt(x - cx, z - cz);
    return setPose(into, x, (front + back) / 2 + lift, z, turn, 1, Math.atan2(front - back, half * 2));
  };
  const lay = (mesh: InstancedMesh, slot: number, x: number, z: number, turn: number, lift: number, half: number): void => { mesh.setMatrixAt(slot, carPose({ x, z, turn }, lift, half, matrix)); };
  const poseOfCabin = ({ at, isBus }: Cabin, into: Matrix4): void => { carPose(at, isBus ? ROAD_M : PAVEMENT_M, isBus ? BUS_HALF_M : TRAM_HALF_M, into); };

  return {
    group, riders: riders.counts,
    setNight: (amount) => {
      beams.visible = amount > 0.2;
      (beams.material as MeshBasicMaterial).opacity = amount * 0.75;
      (shades.material as MeshBasicMaterial).opacity = 1 - amount * 0.4;
    },
    step: (seconds, focus) => {
      guests.step();
      traffic.step(seconds, focus);
      trams.step(seconds);
      boarding.step(seconds, focus);
      walkers.step(seconds, focus);
      riders.step(seconds, focus, boarding.calls);
      let opened = 0;
      if (busMesh) busMesh.count = busPlaces - guests.vehicles.length + guests.count;
      placesOf.forEach(({ vehicle: { x, z, turn, length }, mesh, slot, half, shade, isBus }, i) => {
        const nose = length / 2 - 2.2;
        if (isBus && Math.hypot(x - focus.x, z - focus.z) < CABIN_REACH_M) {
          lay(openBus, opened++, x, z, turn, ROAD_M, half);
          mesh.setMatrixAt(slot, AWAY);
        } else lay(mesh, slot, x, z, turn, ROAD_M, half);
        lay(shades, i, x, z, turn, ROAD_M + 0.02, half);
        shades.setMatrixAt(i, matrix.scale(shade));
        lay(beams, i, x + Math.cos(turn) * nose, z + Math.sin(turn) * nose, turn, ROAD_M + 0.03, half);
      });
      openBus.count = opened;
      openBus.visible = opened > 0;
      cabins.draw(boarding.cabins, poseOfCabin);
      walkers.people.forEach(({ x, z, turn, style }, i) => {
        const { mesh, slot } = personPlaces[i], step = (platformAt(x, z) ?? PAVEMENT_M) - lifts[i], most = STEPS_PER_S * 0.2 * seconds;
        lifts[i] += Math.max(-most, Math.min(most, step));
        mesh.setMatrixAt(slot, setPose(matrix, x, heightAt(x, z) + lifts[i], z, turn, 0.9 + (style % 17) * 0.01));
      });
      for (const { cars, mesh } of rolling) cars.forEach(({ x, z, turn }, slot) => lay(mesh, slot, x, z, turn, PAVEMENT_M, TRAM_HALF_M));
      trams.cars.forEach(({ x, z, turn, kind }, i) => {
        const slot = placesOf.length + i;
        lay(shades, slot, x, z, turn, PAVEMENT_M + 0.03, TRAM_HALF_M);
        shades.setMatrixAt(slot, matrix.scale(TRAM_SHADE.set(kind === "short" ? 5.4 : kind === "long" ? 7.2 : 9.2, 1, 3.7)));
      });
      signals.step();
      for (const mesh of [...vehicleMeshes.values(), openBus, ...people.values(), ...rolling.map(({ mesh }) => mesh), shades, beams]) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
