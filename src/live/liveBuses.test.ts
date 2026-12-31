import { expect, it } from "vitest";
import type { City, RoadPiece } from "../data/cityData";
import { createTraffic } from "../life/traffic";
import type { Feed } from "./busFeed";
import type { FeedState, Fix } from "./liveTypes";
import { createLiveBuses, type Recording } from "./liveBuses";

const street: RoadPiece = { from: 0, to: 1, lengthM: 900, speedKmh: 40, oneWay: false, width: 10, roadClass: "tertiary", line: Float32Array.from([-450, 0, 450, 0]) };
const net = { roads: [street], roadNodes: [{ id: 0, x: -450, z: 0 }, { id: 1, x: 450, z: 0 }] };
const START = Date.parse("2026-12-31T09:37:00Z"), NOW = Date.parse("2027-01-03T08:00:00Z");
const recording: Recording = { start: "2026-12-31T09:37:00Z", lines: { 5: ["25", "הרב פרדס", "אקסטרה ירושלים"] }, buses: [{ line: 5, fixes: [[70, 35.215, 31.783], [500, 35.219, 31.783]] }] };

function setUp(): { live: ReturnType<typeof createLiveBuses>; feed: { state: FeedState; newest: number; fixes: Fix[] }; clock: { time: number } } {
  const clock = { time: NOW }, feed = { state: "connecting" as FeedState, newest: 0, fixes: [] as Fix[] };
  const live = createLiveBuses(net, (onFixes) => ({
    get state() { return feed.state; }, get newest() { return feed.newest; }, nameOf: () => null, wait: () => 0,
    poll: async () => { feed.newest = Math.max(feed.newest, ...feed.fixes.map(({ time }) => time)); onFixes(feed.fixes); },
  } satisfies Feed), async () => ({ ...recording, buses: [{ line: 5, fixes: Array.from({ length: 8 }, (_, i) => [70 + i * 60, 35.215 + i * 0.0005, 31.783] as const) }] }), () => clock.time);
  return { live, feed, clock };
}
const report = (minutesAgo: number, x: number): Fix => ({ bus: "a", time: NOW - minutesAgo * 60_000, lon: 35.217 + x / 94743, lat: 31.783, lineRef: 9 });

it("plays the recording, and says so, when the source cannot be reached", async () => {
  const { live, feed, clock } = setUp();
  feed.state = "down";
  await live.refresh();
  live.guests.step();
  expect(live.state).toBe("recorded");
  expect(live.guests.count).toBe(1);
  expect(live.shownTime).toBe(START + 75_000);
  expect(live.nameOf(5)?.short).toBe("25");
  const before = live.guests.vehicles[0].x;
  for (let i = 0; i < 100; i++) { clock.time += 500; live.guests.step(); }
  expect(live.guests.vehicles[0].x).toBeGreaterThan(before + 20);
  // It starts over at its end.
  for (let i = 0; i < 800; i++) { clock.time += 500; live.guests.step(); expect(live.shownTime).toBeLessThan(START + 501_000); }
});

it("goes from the recording to the live source as soon as that answers, and never back", async () => {
  const { live, feed, clock } = setUp();
  feed.state = "down";
  await live.refresh();
  live.guests.step();
  Object.assign(feed, { state: "live", fixes: [report(10, -100), report(9, 0), report(8, 50), report(7, 100), report(6, 200)] });
  await live.refresh();
  live.guests.step();
  expect(live.state).toBe("live");
  expect(live.shown[0].bus).toBe("a");
  // The newest report is 6 minutes old, and the map stays a little behind it so that the bus always has somewhere to go.
  expect((NOW - live.shownTime) / 60_000).toBeCloseTo(7.75, 5);
  feed.fixes = [];
  feed.state = "old";
  clock.time += 20 * 60_000;
  await live.refresh();
  live.guests.step();
  expect(live.state).toBe("old");
  expect(live.guests.count).toBe(0);
});

it("says that the source is late as soon as the map has run out of positions", async () => {
  const { live, feed, clock } = setUp();
  Object.assign(feed, { state: "live", fixes: [report(10, -100), report(9, 0), report(8, 50), report(7, 100), report(6, 200)] });
  await live.refresh();
  live.guests.step();
  expect(live.state).toBe("live");
  for (let i = 0; i < 135; i++) { clock.time += 1000; live.guests.step(); }
  expect(live.guests.count).toBe(1);
  expect(live.state).toBe("old");
});

it("never goes back in time and never jumps while the source is now 5 and now 9 minutes late", async () => {
  const { live, feed, clock } = setUp();
  let last = 0, furthest = 0, x = NaN, jump = 0, olds = 0;
  for (let second = 0; second < 3600; second++) {
    clock.time = NOW + second * 1000;
    if (second % 60 === 0) {
      const late = [5, 9, 6, 8, 5, 5, 5, 5, 5, 9, 9, 7][(second / 60) % 12] * 60_000, newest = clock.time - late;
      feed.state = "live";
      // The bus goes to and fro on the street at 5 m/s.
      feed.fixes = Array.from({ length: 14 }, (_, i) => newest - (13 - i) * 60_000).map((time) => ({ bus: "a", time, lon: 35.217 + (Math.abs((((time / 200) % 1600) + 1600) % 1600 - 800) - 400) / 94743, lat: 31.783, lineRef: 9 }));
      await live.refresh();
    }
    live.guests.step();
    expect(live.shownTime).toBeGreaterThanOrEqual(last);
    if (second > 0) furthest = Math.max(furthest, live.shownTime - last);
    last = live.shownTime;
    olds += Number(live.state === "old");
    if (second > 0 && live.guests.count > 0) jump = Math.max(jump, Math.abs(live.guests.vehicles[0].x - x));
    x = live.guests.count > 0 ? live.guests.vehicles[0].x : NaN;
  }
  expect(furthest).toBeLessThanOrEqual(1500);
  expect(jump).toBeLessThan(31);
  // When the source goes from 5 to 9 minutes late, nothing new comes for 4 minutes. Saying so is right.
  expect(olds).toBeLessThan(360);
});

it("brings the buses back at the first new answer after the source fell behind", async () => {
  const { live, feed, clock } = setUp(), at = (minute: number): Fix => ({ ...report(0, minute * 20), time: NOW + minute * 60_000 });
  const run = (minutes: number): void => { for (let i = 0; i < minutes * 60; i++) { clock.time += 1000; live.guests.step(); } };
  feed.state = "live";
  feed.fixes = [-10, -9, -8, -7, -6].map(at);
  await live.refresh();
  // Nothing new for 9 minutes: the source goes from 6 to 14 minutes late.
  run(9);
  expect([live.guests.count, live.state]).toEqual([0, "old"]);
  feed.fixes = [-9, -8, -7, -6, -5].map(at);
  await live.refresh();
  run(0.1);
  expect([live.guests.count, live.state]).toEqual([1, "live"]);
});

it("stands still while paused, and empties the map when turned off", async () => {
  const { live, feed, clock } = setUp();
  Object.assign(feed, { state: "live", fixes: [report(10, -100), report(9, 0), report(8, 50), report(7, 100), report(6, 200)] });
  await live.refresh();
  live.guests.step();
  live.setPaused(true);
  const { x } = live.guests.vehicles[0];
  clock.time += 20_000;
  live.guests.step();
  expect(live.guests.vehicles[0].x).toBe(x);
  expect(live.needsFrame()).toBe(false);
  live.setOn(false);
  live.guests.step();
  expect(live.guests.count).toBe(0);
  expect(live.shown).toHaveLength(0);
  expect(live.guests.isOn).toBe(false);
});

it("invented buses stay away while real ones are on, and invented cars do not stand inside a real bus", () => {
  const pieces = Array.from({ length: 6 }, (_, i): RoadPiece => ({ ...street, from: i, to: i + 1, lengthM: 100, line: Float32Array.from([i * 100 - 300, 0, i * 100 - 200, 0]) }));
  const city = { roads: pieces, roadNodes: Array.from({ length: 7 }, (_, id) => ({ id, x: id * 100 - 300, z: 0 })), street: { signals: [], stopLines: [], crossings: [], yields: [] }, lines: [] } as unknown as City;
  const bus = { kind: "bus" as const, colour: "", length: 12.1, x: 0, z: 2.5, turn: 0 };
  const traffic = createTraffic(city, 60, new Set(), { vehicles: [bus], count: 1, isOn: true, step: () => undefined });
  let inside = 0, buses = 0, cars = 0;
  for (let i = 0; i < 1200; i++) {
    traffic.step(0.1, { x: 0, z: 0 });
    for (const { x, z, kind, length } of traffic.vehicles) {
      if (x > 1e5) continue;
      cars += 1;
      buses += Number(kind === "bus");
      inside += Number(Math.abs(z - bus.z) < 1.5 && Math.abs(x) < (length + bus.length) / 2 - 1.5);
    }
  }
  expect(cars).toBeGreaterThan(1000);
  expect(buses).toBe(0);
  expect(inside / cars).toBeLessThan(0.01);
});
