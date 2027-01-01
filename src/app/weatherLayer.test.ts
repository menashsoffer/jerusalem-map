import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Weather } from "../data/weather";
import { pictureOf, wordsOf } from "../ui/weatherChip";
import { createWeatherLayer } from "./weatherLayer";

const START = Date.parse("2027-01-01T08:00:00Z");
const answer = (over: Record<string, unknown> = {}): unknown => ({ current: { time: Date.now() / 1000, temperature_2m: -0.4, weather_code: 61, cloud_cover: 90, precipitation: 1, wind_speed_10m: 10, visibility: 9000, ...over } });
let comeBack = (): void => undefined;
const page = { hidden: false, addEventListener: (_: string, listener: () => void) => { comeBack = listener; } };
const setUp = (reply: () => Promise<unknown>, search = "") => {
  const drawn: (Weather | null)[] = [], fetchJson = vi.fn(reply), chip = { node: {} as HTMLElement, words: null as string | null, show(weather: Weather | null, now: number, isTest: boolean) {
    const { name, degrees, age } = weather ? wordsOf(weather, now) : {};
    this.words = weather && [degrees, name, age, isTest && "test"].filter(Boolean).join(" ");
  }, wait() { this.words = "waiting"; } }, layer = createWeatherLayer({ chip, fetchJson, search, onChange: (weather) => { drawn.push(weather); } });
  return { chip, drawn, fetchJson, layer };
};
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", page);
  page.hidden = false;
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("the weather switch", () => {
  it("asks nobody before it is switched on, and goes on asking while it is on", async () => {
    const { chip, drawn, fetchJson, layer } = setUp(async () => answer());
    expect([fetchJson.mock.calls.length, chip.words]).toEqual([0, null]);
    await layer.load();
    layer.show();
    expect(drawn.map((weather) => weather?.sky)).toEqual(["rain"]);
    expect(layer.isFalling()).toBe(true);
    expect(chip.words).toBe("0° גשם");
    await vi.advanceTimersByTimeAsync(31 * 60_000);
    expect(fetchJson).toHaveBeenCalledTimes(3);
  });
  it("stops asking and gives the fine day back when it is switched off", async () => {
    const { chip, drawn, fetchJson, layer } = setUp(async () => answer());
    await layer.load();
    layer.show();
    layer.hide();
    await vi.advanceTimersByTimeAsync(3 * 3_600_000);
    expect(fetchJson).toHaveBeenCalledTimes(1);
    expect([drawn.at(-1), chip.words, layer.isFalling()]).toEqual([null, null, false]);
  });
  it("is not left on by an answer that comes after the switch", async () => {
    let reply: (value: unknown) => void = () => undefined, isFirst = true;
    const { drawn, layer } = setUp(() => { if (isFirst) { isFirst = false; return Promise.resolve(answer()); } return new Promise((done) => { reply = done; }); });
    await layer.load();
    layer.show();
    await vi.advanceTimersByTimeAsync(16 * 60_000);
    layer.hide();
    reply(answer({ weather_code: 73 }));
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(drawn.map((weather) => weather?.sky ?? null)).toEqual(["rain", null]);
  });
  it("fails without a source, and says when its weather is old", async () => {
    await expect(setUp(async () => { throw new Error("blocked"); }).layer.load()).rejects.toThrow();
    let isDown = false;
    const { chip, layer } = setUp(async () => { if (isDown) throw new Error("down"); return answer(); });
    await layer.load();
    layer.show();
    isDown = true;
    await vi.advanceTimersByTimeAsync(2 * 3_600_000);
    expect(chip.words).toContain("לפני שעתיים");
    await vi.advanceTimersByTimeAsync(75 * 60_000);
    // Still switched on, so it says that it has nothing.
    expect([chip.words, layer.isFalling()]).toEqual(["waiting", false]);
    layer.hide();
    await vi.advanceTimersByTimeAsync(3_600_000);
    layer.show();
    expect(chip.words).toBe("waiting");
    isDown = false;
    await vi.advanceTimersByTimeAsync(16 * 60_000);
    expect(chip.words).toBe("0° גשם");
  });
  it("draws no sun at night", () => {
    const night = Date.parse("2027-01-01T02:00:00Z");
    for (const sky of ["clear", "clouds"] as const) expect([pictureOf(sky, START).includes("rays"), pictureOf(sky, night).includes("rays")]).toEqual([true, false]);
    expect(pictureOf("rain", night)).toBe(pictureOf("rain", START));
  });
  it("calls made-up weather a test, and asks nobody for it", async () => {
    const { chip, fetchJson, layer } = setUp(async () => answer(), "?weather=snow");
    await layer.load();
    layer.show();
    expect(fetchJson).not.toHaveBeenCalled();
    expect([layer.isTest, setUp(async () => answer(), "?weather=lava").layer.isTest]).toEqual([true, false]);
    expect(chip.words).toBe("0° שלג test");
  });
  it("asks nothing while the page is hidden, and at once when somebody comes back", async () => {
    const { fetchJson, layer } = setUp(async () => answer());
    await layer.load();
    layer.show();
    page.hidden = true;
    await vi.advanceTimersByTimeAsync(2 * 3_600_000);
    expect(fetchJson).toHaveBeenCalledTimes(1);
    page.hidden = false;
    comeBack();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchJson).toHaveBeenCalledTimes(2);
  });
});
