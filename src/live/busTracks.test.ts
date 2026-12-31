import { describe, expect, it } from "vitest";
import type { City, RoadPiece } from "../data/cityData";
import { distanceToLine } from "../data/geometry";
import { withBusStreets, type RoadNet } from "./busRoads";
import { createBusTracks, distanceAt, smoothSpeeds, withStops } from "./busTracks";
import type { Fix } from "./liveTypes";

const road = (from: number, to: number, line: number[], oneWay = false): RoadPiece => ({
  from, to, lengthM: 0, speedKmh: 40, oneWay, width: 10, roadClass: "tertiary", line: Float32Array.from(line),
});
const node = (id: number, x: number, z: number): RoadNet["roadNodes"][number] => ({ id, x, z });
/** A street that goes east for 300 m and then south for 300 m. */
const net: RoadNet = { roads: [road(0, 1, [0, 0, 300, 0]), road(1, 2, [300, 0, 300, 300])], roadNodes: [node(0, 0, 0), node(1, 300, 0), node(2, 300, 300)] };
/** Degrees from metres, the other way round than toPlane. Good to a few centimetres this near the middle. */
const fix = (bus: string, seconds: number, x: number, z: number): Fix => ({ bus, time: seconds * 1000, lon: 35.217 + x / 94743, lat: 31.783 - z / 110872, lineRef: 1 });
const run = (from: number, to: number, tracks: ReturnType<typeof createBusTracks>, each: () => void): void => {
  tracks.step(from * 1000, 0);
  for (let second = from; second <= to; second += 0.1) { tracks.step(second * 1000, 0.1); each(); }
};

describe("a bus between two reports", () => {
  it("drives round the corner on the street, not through the houses, on the right-hand side", () => {
    const tracks = createBusTracks(net);
    tracks.add([fix("a", 0, 200, 4), fix("a", 60, 296, 150)]);
    let far = 0;
    run(0, 60, tracks, () => {
      const [{ x, z }] = tracks.shown;
      far = Math.max(far, Math.min(...net.roads.map(({ line }) => distanceToLine(line, x, z))));
      if (x > 210 && x < 280 && z < 10) expect(z).toBeGreaterThan(1);
    });
    expect(far).toBeLessThan(5);
    const [{ x, z, turn }] = tracks.shown;
    expect(z).toBeCloseTo(150, -1);
    // South is a quarter turn, and right of it is west.
    expect(turn).toBeCloseTo(Math.PI / 2, 1);
    expect(x).toBeLessThan(299);
  });
  it("never drives back when its reported place trembles", () => {
    const tracks = createBusTracks(net);
    tracks.add([0, 60, 120, 180].map((time, i) => fix("a", time, [100, 88, 95, 200][i], 0)));
    let last = -Infinity;
    run(0, 180, tracks, () => { expect(tracks.shown[0].x).toBeGreaterThan(last - 0.05); last = tracks.shown[0].x; });
    expect(last).toBeCloseTo(200, -1);
  });
  it("waits a few minutes for the next report and then leaves the map", () => {
    const tracks = createBusTracks(net);
    tracks.add([fix("a", 0, 50, 0), fix("a", 60, 100, 0)]);
    tracks.step(200_000, 0);
    expect(tracks.shown).toHaveLength(1);
    expect(tracks.shown[0].lastFix).toBe(60_000);
    tracks.step(245_000, 0);
    expect(tracks.shown).toHaveLength(0);
  });
  it("does not fly over a long silence or an impossible distance", () => {
    const tracks = createBusTracks(net);
    tracks.add([fix("a", 0, 10, 0), fix("a", 600, 290, 0), fix("b", 0, 10, 0), fix("b", 5, 290, 0)]);
    tracks.step(300_000, 0);
    expect(tracks.shown.find(({ bus }) => bus === "a")).toBeUndefined();
    tracks.step(4_900, 0);
    expect(tracks.shown.find(({ bus }) => bus === "b")?.x).toBeLessThan(20);
  });
  it("leaves out a report that is far from every street", () => {
    const tracks = createBusTracks(net);
    tracks.add([fix("a", 0, 100, 200)]);
    tracks.step(0, 0);
    expect(tracks.shown).toHaveLength(0);
  });
});

/** Gives the reports as the source does: each one 7 minutes late, in answers a minute apart. Returns the longest step back and the longest jump in one picture. */
function playLive(reports: readonly Fix[], from: number, to: number): { back: number; jump: number; ends: Map<string, { x: number; z: number }> } {
  const tracks = createBusTracks(net), last = new Map<string, { x: number; z: number; turn: number }>();
  let back = 0, jump = 0, known = -Infinity;
  for (let now = from; now <= to; now += 0.05) {
    if (Math.floor(now / 60) !== Math.floor((now - 0.05) / 60) || now === from) {
      const newest = (Math.floor(now / 60) * 60 - 420) * 1000;
      tracks.add(reports.filter(({ time }) => time > known && time <= newest));
      known = newest;
    }
    tracks.step((now - 420 - 105) * 1000, now === from ? 0 : 0.05);
    for (const { bus, x, z, turn } of tracks.shown) {
      const old = last.get(bus);
      if (old) {
        back = Math.max(back, -((x - old.x) * Math.cos(old.turn) + (z - old.z) * Math.sin(old.turn)));
        jump = Math.max(jump, Math.hypot(x - old.x, z - old.z));
      }
      last.set(bus, { x, z, turn });
    }
  }
  return { back, jump, ends: last };
}

it("neither jumps nor drives back when new reports change what was guessed", () => {
  // Stands, starts, stops and goes on, with reports up to two minutes apart. A second bus follows close behind.
  const places: [number, number][] = [[0, 20], [60, 22], [150, 140], [200, 145], [320, 290], [380, 292], [440, 420], [560, 560]];
  const at = (metres: number): [number, number] => (metres <= 300 ? [metres, 0] : [300, metres - 300]);
  const reports = places.flatMap(([time, metres]) => [fix("a", time, ...at(metres)), fix("b", time + 8, ...at(Math.max(0, metres - 6)))]).sort((a, b) => a.time - b.time);
  const { back, jump, ends } = playLive(reports, 590, 1150);
  expect(back).toBeLessThan(0.02);
  // 25 m/s in a twentieth of a second.
  expect(jump).toBeLessThan(1.25);
  expect(ends.get("a")?.z).toBeCloseTo(260, -1);
});

it("moves over to the lane of the next street little by little", () => {
  const wide: RoadPiece = { ...road(0, 1, [0, 0, 150, 0], true), width: 9.5, roadClass: "secondary" }, narrow: RoadPiece = { ...road(1, 2, [150, 0, 300, 0], true), width: 6, roadClass: "residential" };
  const tracks = createBusTracks({ roads: [wide, narrow], roadNodes: [node(0, 0, 0), node(1, 150, 0), node(2, 300, 0)] });
  tracks.add([fix("a", 0, 20, 0), fix("a", 30, 280, 0)]);
  let last = NaN, most = 0;
  run(0, 30, tracks, () => { const { z } = tracks.shown[0]; if (!Number.isNaN(last)) most = Math.max(most, Math.abs(z - last)); last = z; });
  // At 9 m/s and ten pictures a second.
  expect(most).toBeLessThan(0.35);
  expect(last).toBeLessThan(0);
});

it("shows the line that the bus had at the moment that is shown", () => {
  const tracks = createBusTracks(net);
  tracks.add([fix("a", 0, 50, 0), { ...fix("a", 60, 100, 0), lineRef: 2 }]);
  tracks.step(30_000, 0);
  expect(tracks.shown[0].lineRef).toBe(1);
  tracks.step(61_000, 0);
  expect(tracks.shown[0].lineRef).toBe(2);
});

it("keeps two buses that report the same place one behind the other", () => {
  const tracks = createBusTracks(net);
  tracks.add(["a", "b"].flatMap((bus) => [fix(bus, 0, 100, 0), fix(bus, 60, 200, 0)]));
  tracks.step(30_000, 0);
  const [a, b] = tracks.shown;
  expect(Math.abs(a.x - b.x)).toBeGreaterThan(12);
});

it("keeps the curve through the reports going forward and through every one of them", () => {
  const times = [0, 60, 120, 180, 240], dist = [0, 10, 10, 400, 420], speed = smoothSpeeds(times, dist);
  let last = 0;
  for (let time = 0; time <= 240; time++) {
    const now = distanceAt({ times, dist, speed }, time);
    expect(now).toBeGreaterThanOrEqual(last - 1e-9);
    last = now;
  }
  times.forEach((time, i) => expect(distanceAt({ times, dist, speed }, time)).toBeCloseTo(dist[i], 6));
});

it("adds the streets that only buses may enter, joined to the rest", () => {
  const line = (values: number[]): City["lines"][number] => ({ kind: "drive", width: 6, name: null, line: Float32Array.from(values) });
  // Two drawn pieces lead from one end of the net to the other. Only their outer ends are junctions of the private roads.
  const { roads, roadNodes } = withBusStreets({ ...net, lines: [line([0, 0, 300, 0]), line([300, 0, 300, 300]), line([0, 0, 0, 300]), line([0, 300, 300, 300])] });
  expect(roads).toHaveLength(net.roads.length + 2);
  expect(roadNodes).toHaveLength(4);
  const tracks = createBusTracks({ roads, roadNodes });
  tracks.add([fix("a", 0, 0, 100), fix("a", 60, 100, 300)]);
  tracks.step(30_000, 0);
  expect(tracks.shown[0].x).toBeLessThan(5);
});

describe("a guessed halt at a stop between two reports", () => {
  it("keeps the time and the place of every report", () => {
    const times = [0, 60_000, 120_000], dist = [0, 200, 420], halted = withStops(times, dist, [100, 300]);
    times.forEach((time, i) => expect(distanceAt({ ...halted, speed: smoothSpeeds(halted.times, halted.dist) }, time)).toBeCloseTo(dist[i], 6));
    expect(halted.times).toHaveLength(7);
    for (let i = 1; i < halted.times.length; i++) expect(halted.times[i]).toBeGreaterThan(halted.times[i - 1]);
  });
  it("is left out where the bus had no time for it", () => {
    expect(withStops([0, 60_000], [0, 600], [300]).times).toHaveLength(2);
  });
  it("lets the bus stand beside a stop on its right, and not for one across the street", () => {
    const longest = (stop: { x: number; z: number }): number => {
      const tracks = createBusTracks(net, () => 0, [stop]);
      tracks.add([fix("a", 0, 20, 2.5), fix("a", 60, 200, 2.5)]);
      let stood = 0, most = 0, before = NaN;
      run(0, 60, tracks, () => {
        const [{ x }] = tracks.shown;
        stood = Math.abs(x - before) < 0.005 ? stood + 0.1 : 0;
        if (stood > most) { most = stood; if (most > 5) expect(x).toBeCloseTo(110, 0); }
        before = x;
      });
      return most;
    };
    expect(longest({ x: 110, z: 7 })).toBeGreaterThan(9);
    expect(longest({ x: 110, z: -7 })).toBeLessThan(1);
  });
});
