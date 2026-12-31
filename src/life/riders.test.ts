import { expect, it } from "vitest";
import areas from "../../public/data/areas.json?raw";
import base from "../../public/data/base.json?raw";
import buildings from "../../public/data/buildings.json?raw";
import edges from "../../public/data/edges.json?raw";
import lines from "../../public/data/lines.json?raw";
import street from "../../public/data/street.json?raw";
import trees from "../../public/data/trees.json?raw";
import { parseCity } from "../data/cityData";
import { createRoadFinder, createTrackFinder } from "../data/roadFinder";
import { createRoofFinder } from "../data/roofs";
import { createPlatformFinder } from "../scene/lightRail";
import { poseAt } from "../scene/markings";
import { createBoarding, getIn, getOut, type Call } from "./boarding";
import { busHalts } from "./busHalts";
import { planPlaces } from "./places";
import { createRiders } from "./riders";
import { createTraffic, type Vehicle } from "./traffic";
import { createTrams, isTrackFree } from "./trams";
import { createWalkers, touchesTrack } from "./walkers";

const city = parseCity(Object.fromEntries(Object.entries({ areas, base, buildings, edges, lines, street, trees }).map(([name, text]) => [name, JSON.parse(text)])) as unknown as Parameters<typeof parseCity>[0]);
const roofAt = createRoofFinder(city.buildings), isRoad = createRoadFinder(city), isTrack = createTrackFinder(city), platformAt = createPlatformFinder(city);
const places = planPlaces(city, (x, z) => roofAt(x, z) === null && !isRoad(x, z) && !isTrack(x, z));
const { crossings } = city.street, overTracks = new Set(crossings.flatMap((crossing, i) => (touchesTrack(crossing, isTrack) ? [i] : [])));
const setUp = (amount: number, isFree: (x: number, z: number) => boolean) => {
  const walkers = createWalkers(city, { roofAt, isRoad: (x, z) => isRoad(x, z) || isTrack(x, z), isAsphalt: isRoad, canCross: (i) => !overTracks.has(i) || isFree(crossings[i].x, crossings[i].z) }, new Set(), amount);
  return { walkers, riders: createRiders(places, walkers, { tram: 10, bus: 3 }, isFree) };
};
const newBus = (x: number, z: number, turn: number, dwell?: number): Vehicle => ({ kind: "bus", colour: "#ffffff", length: 12.1, x, z, turn, key: "a", dwell });

it("finds a platform for every stop of the tram, and lets people wait only on it and clear of the track", () => {
  const platforms = places.filter(({ kind }) => kind === "tram");
  expect(platforms).toHaveLength(city.street.railStops.flat().length);
  for (const { spots } of platforms) {
    expect(spots.length).toBeGreaterThan(12);
    for (const { x, z } of spots) {
      expect(platformAt(x, z)).not.toBeNull();
      expect(roofAt(x, z)).toBeNull();
    }
    expect(spots.filter(({ x, z }) => isTrack(x, z))).toHaveLength(0);
  }
});

it("lets people wait beside bus stops, off the road", () => {
  const stops = places.filter(({ kind }) => kind === "bus");
  expect(stops.length).toBeGreaterThan(100);
  for (const { x, z, spots } of stops) for (const spot of spots) {
    expect(isRoad(spot.x, spot.z)).toBe(false);
    expect(Math.hypot(spot.x - x, spot.z - z)).toBeLessThan(5.5);
  }
});

it("has the stop on the right of a bus that halts there", () => {
  const halts = busHalts(city);
  expect(halts.length).toBeGreaterThan(80);
  expect(new Set(halts.map(({ stop }) => stop)).size).toBe(halts.length);
  for (const { road, isReversed, at, side, stop } of halts) {
    expect(city.roads[road].oneWay && isReversed).toBe(false);
    if (!places.some((place) => place.kind === "bus" && place.stop === stop)) continue;
    // The bus that stands there opens its doors for this very stop, or for one right beside it.
    const { line } = city.roads[road], length = line.reduce((sum, _, i) => (i % 2 === 0 && i > 0 ? sum + Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]) : sum), 0);
    const pose = poseAt(line, isReversed ? length - at : at), way = isReversed ? -1 : 1, dx = pose.dx * way, dz = pose.dz * way;
    const boarding = createBoarding([], [newBus(pose.x - dz * side, pose.z + dx * side, Math.atan2(dz, dx), 10)], places);
    for (let i = 0; i < 60; i++) boarding.step(0.05, pose);
    expect(boarding.calls).toHaveLength(1);
    expect(Math.hypot(places[boarding.calls[0].place].x - city.street.stops[stop].x, places[boarding.calls[0].place].z - city.street.stops[stop].z)).toBeLessThan(12);
  }
});

it("lets people get on and off the tram at the platform, and only while its doors are open", () => {
  const trams = createTrams(city), { walkers, riders } = setUp(120, (x, z) => isTrackFree(trams.trains, x, z)), boarding = createBoarding(trams.trains, [], places), focus = { x: 125, z: 13 };
  const own = new Set(places.flatMap((place, i) => (Math.hypot(place.x - focus.x, place.z - focus.z) < 100 ? [i] : [])));
  let before = { ...riders.counts }, shut = 99, most = 0;
  for (let i = 0; i < 20 * 400; i++) {
    trams.step(0.05);
    boarding.step(0.05, focus);
    walkers.step(0.05, focus);
    riders.step(0.05, focus, boarding.calls);
    const { counts } = riders;
    shut = boarding.calls.some(({ place }) => own.has(place)) ? 0 : shut + 0.05;
    // Whoever is in the door when it closes gets in.
    if (counts.boarded > before.boarded || counts.left > before.left) expect(shut).toBeLessThan(0.6);
    before = { ...counts };
    most = Math.max(most, counts.waiting);
    for (const { halt, cars } of trams.trains) if (!halt) for (const { x, z } of cars) if (x < 1e5) for (const person of walkers.people) {
      if (Math.abs(person.x - x) < 1 && Math.abs(person.z - z) < 1) throw new Error(`a tram drives through someone at ${person.x} ${person.z} ${i} ${JSON.stringify(person)}`);
    }
  }
  expect(before.boarded).toBeGreaterThan(8);
  expect(before.left).toBeGreaterThan(8);
  expect(most).toBeGreaterThan(8);
  expect(walkers.people.filter(({ x, z }) => x < 1e5 && roofAt(x, z) !== null)).toHaveLength(0);
}, 60_000);

it("lets those who got off a tram between two tracks reach the pavement, and nobody meets a tram on the way", () => {
  // The island platforms, with a track on both sides.
  const islands = places.filter(({ kind, x, z }, i) => kind === "tram" && places.some((other, k) => k !== i && other.kind === "tram" && Math.hypot(other.x - x, other.z - z) < 8 && other.dx * places[i].dx + other.dz * places[i].dz < 0));
  expect(islands.length).toBeGreaterThan(0);
  const focus = islands[0], trams = createTrams(city), { walkers, riders } = setUp(120, (x, z) => isTrackFree(trams.trains, x, z)), boarding = createBoarding(trams.trains, [], places);
  let most = 0, nearest = 99;
  for (let i = 0; i < 20 * 500; i++) {
    trams.step(0.05);
    boarding.step(0.05, focus);
    walkers.step(0.05, focus);
    riders.step(0.05, focus, boarding.calls);
    most = Math.max(most, riders.counts.waiting);
    for (const { halt, cars } of trams.trains) if (!halt) for (const { x, z } of cars) if (x < 1e5) for (const person of walkers.people) nearest = Math.min(nearest, Math.hypot(person.x - x, person.z - z));
  }
  expect(nearest).toBeGreaterThan(1.4);
  expect(riders.counts.left).toBeGreaterThan(5);
  // One platform for two tracks: at most the people of both. More would mean that those who got off stay.
  expect(most).toBeLessThanOrEqual(20);
}, 60_000);

it("lets nobody pile up at the crossings beside the platforms", () => {
  const isFor = ({ rail, stop }: (typeof places)[number]): boolean => rail === 4 && stop === 6, focus = places.find(isFor) as (typeof places)[number];
  const trams = createTrams(city), { walkers, riders } = setUp(120, (x, z) => isTrackFree(trams.trains, x, z)), boarding = createBoarding(trams.trains, [], places);
  for (let i = 0; i < 10 * 1200; i++) {
    trams.step(0.1);
    boarding.step(0.1, focus);
    walkers.step(0.1, focus);
    riders.step(0.1, focus, boarding.calls);
  }
  expect(riders.counts.left).toBeGreaterThan(30);
  expect(riders.counts.boarded).toBeGreaterThan(20);
  const beside = crossings.filter(({ x, z }) => focus.ends.some(([ex, ez]) => Math.hypot(ex - x, ez - z) < 15));
  expect(beside.length).toBeGreaterThan(0);
  expect(walkers.people.filter((person) => beside.some(({ x, z, wide }) => Math.hypot(person.x - x, person.z - z) < wide / 2 + 6)).length).toBeLessThan(15);
}, 60_000);

it("shuts the doors of a real bus that moves on while everything else is paused", () => {
  const halt = busHalts(city)[20], stop = city.street.stops[halt.stop], { line } = city.roads[halt.road], along = Math.atan2(line[3] - line[1], line[2] - line[0]), turn = halt.isReversed ? along + Math.PI : along;
  const bus = newBus(stop.x + Math.sin(turn) * 3.5, stop.z - Math.cos(turn) * 3.5, turn), boarding = createBoarding([], [bus], places);
  for (let i = 0; i < 100; i++) boarding.step(0.05, stop);
  expect(boarding.calls).toHaveLength(1);
  bus.x += Math.cos(turn) * 0.5;
  boarding.step(0, stop);
  expect(boarding.calls).toHaveLength(0);
  expect(boarding.cabins[0].open[0]).toBe(0);
});

it("opens the doors of a real bus only while it stands at a stop, and never moves or holds it", () => {
  const halt = busHalts(city)[20], place = places.findIndex(({ kind, stop }) => kind === "bus" && stop === halt.stop), { x, z } = city.street.stops[halt.stop];
  const { line } = city.roads[halt.road], along = Math.atan2(line[3] - line[1], line[2] - line[0]), turn = halt.isReversed ? along + Math.PI : along, dx = Math.cos(turn), dz = Math.sin(turn);
  const start = { x: x + dz * 3.5, z: z - dx * 3.5 }, bus = newBus(start.x, start.z, turn), boarding = createBoarding([], [bus], places);
  const run = (seconds: number, speed: number): Call[] => {
    const seen: Call[] = [];
    for (let i = 0; i < seconds * 20; i++) {
      bus.x += dx * speed * 0.05;
      bus.z += dz * speed * 0.05;
      const was = { ...bus };
      boarding.step(0.05, start);
      expect(bus).toEqual(was);
      seen.push(...boarding.calls);
    }
    return seen;
  };
  expect(run(1, 1)).toHaveLength(0);
  const calls = run(5, 0);
  expect(calls.length).toBeGreaterThan(20);
  expect(calls[0].place).toBe(place);
  expect(calls[0].left).toBe(Infinity);
  run(0.2, 2);
  expect(boarding.calls).toHaveLength(0);
  expect(boarding.cabins[0].open[0]).toBe(0);
  // It stands far from any stop: at a light, or in a queue.
  [bus.x, bus.z] = [start.x + dz * 40, start.z - dx * 40];
  expect(run(4, 0)).toHaveLength(0);
});

it("halts an invented bus at the stops, and lets it go on", () => {
  const { street: details } = city, focus = details.stops[busHalts(city)[20].stop], traffic = createTraffic(city, 120), buses = traffic.vehicles.filter(({ kind }) => kind === "bus");
  let halts = 0, before = buses.map(() => 0);
  const stood = buses.map(() => 0);
  for (let i = 0; i < 10 * 240; i++) {
    traffic.step(0.1, focus);
    buses.forEach(({ dwell = 0, x, z }, k) => {
      if (dwell > 0 && before[k] === 0) {
        halts++;
        expect(Math.min(...details.stops.map((stop) => Math.hypot(stop.x - x, stop.z - z)))).toBeLessThan(12);
      }
      stood[k] = dwell > 0 ? stood[k] + 0.1 : 0;
      expect(stood[k]).toBeLessThan(16);
    });
    before = buses.map(({ dwell = 0 }) => dwell);
  }
  expect(halts).toBeGreaterThan(4);
}, 60_000);

it("counts who is inside, and leaves the driver at the wheel", () => {
  const boarding = createBoarding([], [newBus(0, 0, 0)], []);
  boarding.step(0.1, { x: 0, z: 0 });
  const [cabin] = boarding.cabins, inside = (): number => cabin.seats.filter(Boolean).length, before = inside();
  getIn(cabin, 0.5);
  expect(inside()).toBe(before + 1);
  while (getOut(cabin, 0.3));
  expect(inside()).toBe(1);
  expect(cabin.seats[0]).toBe(true);
});
