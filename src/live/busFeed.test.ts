import { describe, expect, it } from "vitest";
import { createBusFeed, destinationOf, readFixes } from "./busFeed";
import type { Fix } from "./liveTypes";

const NOW = Date.parse("2026-12-31T10:00:00Z"), MINUTE = 60_000;
const row = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 1, recorded_at_time: "2026-12-31T09:54:00+00:00", lon: 35.217, lat: 31.783, siri_route__line_ref: 5650, siri_route__operator_ref: 38,
  siri_ride__id: 7, siri_ride__scheduled_start_time: "2026-12-31T09:30:00+00:00", siri_ride__vehicle_ref: "a", ...over,
});

describe("reading positions", () => {
  it("leaves out places off the map, times in the future and broken rows", () => {
    const rows = [row(), row({ siri_ride__vehicle_ref: "b", lon: 35.1 }), row({ siri_ride__vehicle_ref: "c", recorded_at_time: "2026-12-31T10:20:00+00:00" }), row({ siri_ride__vehicle_ref: "d", lat: null }), row({ siri_ride__vehicle_ref: "e", recorded_at_time: null }), null];
    expect(readFixes(rows, NOW).map(({ bus }) => bus)).toEqual(["38/a"]);
  });
  it("counts a bus once when it is listed under two rides, with the ride it is on", () => {
    const early = row({ siri_route__line_ref: 1, siri_ride__scheduled_start_time: "2026-12-31T08:00:00+00:00" }), next = row({ siri_route__line_ref: 3, siri_ride__scheduled_start_time: "2026-12-31T10:30:00+00:00" });
    expect(readFixes([next, row(), early], NOW).map(({ lineRef }) => lineRef)).toEqual([5650]);
  });
  it("refuses an answer that is not a list", () => { expect(() => readFixes({ detail: "error" }, NOW)).toThrow(); });
});

it("takes the destination from the long name of a line", () => {
  expect(destinationOf("תחנה תפעולית/ביטוח לאומי-ירושלים<->הרב אברהם רביץ/מזל טלה-ירושלים-1#")).toBe("הרב אברהם רביץ/מזל טלה");
  expect(destinationOf("מסוף דרך שכם-ירושלים<->תחנה מרכזית-בית שמש-30")).toBe("תחנה מרכזית, בית שמש");
  expect(destinationOf("")).toBe("");
});

/** A source that gives the answers in turn. An Error stands for a failed request. */
function source(answer: (path: string, url: URL) => unknown): { feed: ReturnType<typeof createBusFeed>; asked: URL[]; got: Fix[]; clock: { time: number } } {
  const asked: URL[] = [], got: Fix[] = [], clock = { time: NOW };
  const feed = createBusFeed({
    now: () => clock.time, onFixes: (fixes) => got.push(...fixes),
    fetchJson: async (text) => {
      const url = new URL(text), given = answer(url.pathname.slice(1), url);
      asked.push(url);
      if (given instanceof Error) throw given;
      return given;
    },
  });
  return { feed, asked, got, clock };
}

describe("the state of the source", () => {
  it("is live while positions are recent, and old when they stop", async () => {
    const { feed, clock, asked } = source((path) => (path.startsWith("siri_vehicle") ? [row()] : []));
    expect(feed.state).toBe("connecting");
    await feed.poll();
    expect(feed.state).toBe("live");
    expect(feed.newest).toBe(NOW - 6 * MINUTE);
    clock.time += 15 * MINUTE;
    await feed.poll();
    expect(feed.state).toBe("old");
    // The second question only covers what is new.
    const from = asked.filter(({ pathname }) => pathname.includes("vehicle")).map((url) => Date.parse(url.searchParams.get("recorded_at_time_from") ?? ""));
    expect(from[0]).toBe(NOW - 12 * MINUTE);
    expect(from[1]).toBeGreaterThan(NOW - 8 * MINUTE);
  });
  /** A source that gives a report a minute, and is as late as `set.late` says. The last bus came at `set.last`. */
  const lateSource = (minutes: number): ReturnType<typeof source> & { set: { late: number; last: number } } => {
    const set = { late: minutes * MINUTE, last: Infinity };
    const made = source((path, { searchParams }) => {
      const seen = made.clock.time - set.late;
      if (path.includes("snapshots")) return [{ snapshot_id: new Date(seen).toISOString().slice(0, 16).replace(/[-T:]/g, "/"), etl_status: "loaded" }];
      if (!path.includes("vehicle")) return [];
      const from = Date.parse(searchParams.get("recorded_at_time_from") ?? ""), rows: Record<string, unknown>[] = [];
      for (let time = Math.min(seen, set.last); time >= from && rows.length < 100; time -= MINUTE) rows.push(row({ recorded_at_time: new Date(time).toISOString() }));
      return rows;
    });
    return { ...made, set };
  };
  it.each([[9, "live"], [12.5, "live"], [19.5, "live"], [40, "old"]])("still finds the buses when the source runs %d minutes late", async (late, state) => {
    const { feed, asked, got, clock } = lateSource(late);
    await feed.poll();
    expect(feed.state).toBe(state);
    expect(new Set(got.map(({ time }) => time)).size).toBeGreaterThan(10);
    clock.time += MINUTE;
    await feed.poll();
    expect([feed.state, feed.newest]).toEqual([state, clock.time - late * MINUTE]);
    // One extra question at the start, and one a minute after that.
    expect(asked.filter(({ pathname }) => pathname.includes("vehicle"))).toHaveLength(3);
  });
  it("does not call a slow source out of reach when the longer question fails once", async () => {
    let isBroken = true;
    const { feed, clock } = source((path, { searchParams }) => {
      if (!path.includes("vehicle")) return [];
      const time = clock.time - 13 * MINUTE;
      if (Date.parse(searchParams.get("recorded_at_time_from") ?? "") > time) return [];
      return isBroken ? new Error("500") : [row({ recorded_at_time: new Date(time).toISOString() })];
    });
    await feed.poll();
    expect(feed.state).toBe("old");
    isBroken = false;
    await feed.poll();
    expect(feed.state).toBe("live");
  });
  it("finds the buses again when the page comes back from the background to a source that has fallen behind", async () => {
    const { feed, clock, set } = lateSource(6);
    await feed.poll();
    clock.time += 90 * MINUTE;
    set.late = 13 * MINUTE;
    await feed.poll();
    expect([feed.state, feed.newest]).toEqual(["live", clock.time - 13 * MINUTE]);
  });
  it("calls the street empty after the last bus, and not when the source fell behind", async () => {
    const { feed, clock, set } = lateSource(6);
    await feed.poll();
    set.last = clock.time - 6 * MINUTE;
    clock.time += 8 * MINUTE;
    await feed.poll();
    expect(feed.state).toBe("quiet");
    const slow = lateSource(6);
    await slow.feed.poll();
    slow.clock.time += 9 * MINUTE;
    slow.set.late = 15 * MINUTE;
    await slow.feed.poll();
    expect(slow.feed.state).toBe("live");
    // Opened long after the last bus: an old position is no sign of a slow source.
    const late = lateSource(6);
    late.set.last = late.clock.time - 40 * MINUTE;
    await late.feed.poll();
    expect(late.feed.state).toBe("quiet");
  });
  it("tells an empty street from a source that stopped", async () => {
    const at = (snapshot: string): ReturnType<typeof source> => source((path) => (path.startsWith("siri_snapshots") ? [{ snapshot_id: "2026/12/31/10/00", etl_status: "loading" }, { snapshot_id: snapshot, etl_status: "loaded" }] : []));
    const quiet = at("2026/12/31/09/55"), stuck = at("2026/12/31/07/00");
    await quiet.feed.poll();
    await stuck.feed.poll();
    expect([quiet.feed.state, stuck.feed.state]).toEqual(["quiet", "old"]);
  });
  it("is down when there was never an answer, and then asks rarely", async () => {
    const { feed } = source(() => new TypeError("Failed to fetch"));
    const waits: number[] = [];
    for (let i = 0; i < 4; i++) { await feed.poll(); waits.push(feed.wait() / MINUTE); }
    expect(feed.state).toBe("down");
    // One bad moment is not a blocked page.
    expect(waits).toEqual([1, 2, 10, 10]);
  });
  it("waits longer after each failure and never asks more than once a minute", async () => {
    let isBroken = false;
    const { feed } = source((path) => (isBroken ? new Error("500") : path.startsWith("siri_vehicle") ? [row()] : []));
    await feed.poll();
    const waits = [feed.wait()], states: string[] = [];
    isBroken = true;
    for (let i = 0; i < 5; i++) { await feed.poll(); waits.push(feed.wait()); states.push(feed.state); }
    expect(waits.map((wait) => wait / MINUTE)).toEqual([1, 1, 2, 4, 8, 8]);
    expect(states.slice(0, 2)).toEqual(["live", "old"]);
  });
});

it("asks for the name of a line once, and again if that failed", async () => {
  let isBroken = true;
  const { feed, asked } = source((path) => (path.startsWith("siri_vehicle") ? [row()] : isBroken ? new Error("500")
    : [{ line_ref: 5650, route_short_name: "44", route_long_name: "" }, { line_ref: 5650, route_short_name: "45", route_long_name: "א-ירושלים<->ב-ירושלים-1#", agency_name: "אקסטרה ירושלים" }]));
  await feed.poll();
  expect(feed.nameOf(5650)).toBeNull();
  isBroken = false;
  await feed.poll();
  await feed.poll();
  expect(feed.nameOf(5650)).toEqual({ short: "45", to: "ב", operator: "אקסטרה ירושלים" });
  expect(asked.filter(({ pathname }) => pathname.startsWith("/gtfs"))).toHaveLength(2);
});
