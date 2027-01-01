import { describe, expect, it } from "vitest";
import { createWeatherFeed, readWeather, SOURCE_URL, testWeather, type Sky } from "./weather";

const MIN = 60_000, T = 1_798_750_800;
const answer = (over: Record<string, unknown> = {}): unknown => ({ current: { time: T, temperature_2m: 9.4, weather_code: 61, cloud_cover: 88, precipitation: 0.6, wind_speed_10m: 17.3, visibility: 9000, ...over } });

describe("the weather now", () => {
  it("asks only about the place of the map, and says nothing about the person", () => {
    const url = new URL(SOURCE_URL);
    expect([url.host, url.searchParams.get("latitude"), url.searchParams.get("longitude")]).toEqual(["api.open-meteo.com", "31.783", "35.217"]);
    expect([...url.searchParams.keys()].sort()).toEqual(["current", "latitude", "longitude", "timeformat"]);
  });
  it("reads an answer, and nothing that is no weather", () => {
    expect(readWeather(answer())).toEqual({ sky: "rain", temperatureC: 9.4, cloudShare: 0.88, rainMm: 0.6, windKmh: 17.3, visibilityM: 9000, at: T * 1000 });
    for (const bad of [null, "sorry", { error: true }, answer({ temperature_2m: null }), answer({ temperature_2m: 900 }), answer({ weather_code: 7 })]) expect(readWeather(bad)).toBeNull();
    const codes: Partial<Record<Sky, number>> = { clear: 0, clouds: 2, overcast: 3, fog: 45, drizzle: 51, snow: 73, storm: 95 };
    for (const [sky, code] of Object.entries(codes)) expect(readWeather(answer({ weather_code: code }))?.sky).toBe(sky);
  });
  it("keeps the last weather for a while, waits longer after each failure and gives up what is hours old", async () => {
    let clock = T * 1000, reply = async (): Promise<unknown> => answer();
    const feed = createWeatherFeed({ now: () => clock, fetchJson: () => reply() });
    expect(feed.now()).toBeNull();
    await feed.refresh();
    expect([feed.state(), feed.wait()]).toEqual(["live", 15 * MIN]);
    reply = async () => { throw new Error("down"); };
    const waits: number[] = [];
    for (let i = 0; i < 6; i++) { await feed.refresh(); waits.push(feed.wait() / MIN); }
    expect(waits).toEqual([1, 2, 4, 8, 15, 15]);
    clock += 61 * MIN;
    expect(feed.state()).toBe("old");
    clock += 120 * MIN;
    expect([feed.state(), feed.now()]).toEqual(["none", null]);
  });
  it("makes up weather only when the address asks for it", () => {
    expect(testWeather("?weather=snow", 5)).toMatchObject({ sky: "snow", at: 5 });
    expect([testWeather("", 5), testWeather("?weather=lava", 5)]).toEqual([null, null]);
  });
});
