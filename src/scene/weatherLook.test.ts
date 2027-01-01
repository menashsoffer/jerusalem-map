import { Color } from "three";
import { describe, expect, it } from "vitest";
import type { Sky, Weather } from "../data/weather";
import { moodOf, under } from "./light";
import { momentOf, type Hour } from "./moment";
import { BOX, dropAt, dropSeeds, lookOf } from "./weatherLook";

const SKIES: readonly Sky[] = ["clear", "clouds", "overcast", "fog", "drizzle", "rain", "snow", "storm"];
const of = (sky: Sky, more: Partial<Weather> = {}): Weather => ({ sky, temperatureC: 12, cloudShare: 0.5, rainMm: 0, windKmh: 10, visibilityM: null, at: 0, ...more });
const brightness = (colour: string): number => { const { r, g, b } = new Color(colour); return r * 0.2126 + g * 0.7152 + b * 0.0722; };

describe("the look of a weather", () => {
  it("stays in range, also when the source leaves something out", () => {
    for (const sky of SKIES) for (const more of [{}, { rainMm: NaN, cloudShare: NaN }, { rainMm: 60, visibilityM: 0 }, { visibilityM: NaN }]) {
      const { haze, ...shares } = lookOf(of(sky, more));
      for (const share of Object.values(shares)) expect(share >= 0 && share <= 1).toBe(true);
      expect(haze >= 1 && haze <= 12).toBe(true);
    }
  });
  it("never hides the houses behind rain", () => {
    for (const sky of ["drizzle", "rain", "storm"] as const) expect(lookOf(of(sky, { visibilityM: 300 })).haze).toBeLessThanOrEqual(4);
    expect(lookOf(of("fog")).haze).toBeGreaterThan(6);
  });
  it("wets and whitens only when something falls", () => {
    for (const sky of ["clear", "clouds", "overcast"] as const) expect(lookOf(of(sky, { rainMm: 2 }))).toMatchObject({ wet: 0, drops: 0, snow: 0 });
    expect(lookOf(of("rain")).snow).toBe(0);
    expect(lookOf(of("snow"))).toMatchObject({ drops: 0 });
  });
});

describe("the light under a weather", () => {
  const hours: readonly Hour[] = ["day", "sunset", "night"];
  it("leaves a clear day as it was painted, without most of its clouds", () => {
    for (const hour of hours) {
      const mood = moodOf(momentOf(hour, 0)), { clouds, ...rest } = under(mood, lookOf(of("clear", { cloudShare: 0 })));
      expect({ ...rest, clouds: mood.clouds }).toEqual(mood);
      expect(clouds).toBeLessThan(0.1);
    }
  });
  it("gets dimmer and greyer the worse it is, and never turns day into night", () => {
    for (const hour of hours) {
      const mood = moodOf(momentOf(hour, 0)), suns = (["clear", "clouds", "overcast", "storm"] as const).map((sky) => under(mood, lookOf(of(sky))).sunPower);
      expect([...suns].sort((a, b) => b - a)).toEqual(suns);
      const storm = under(mood, lookOf(of("storm")));
      expect(brightness(storm.horizon) / brightness(mood.horizon)).toBeGreaterThan(0.6);
      expect(storm.night).toBe(mood.night);
    }
  });
});

describe("drops", () => {
  const seeds = dropSeeds(300), seed = (i: number): [number, number, number, number] => [seeds[i * 4], seeds[i * 4 + 1], seeds[i * 4 + 2], seeds[i * 4 + 3]];
  it("stay around the eye but do not move along with it", () => {
    let jumps = 0;
    for (const isSnow of [false, true]) for (let i = 0; i < 300; i++) {
      const eye = [1200, 760, -300] as const, here = dropAt(seed(i), 3599, eye, [3, 1], isSnow), there = dropAt(seed(i), 3599, [1200.5, 760, -300], [3, 1], isSnow);
      [BOX.x, BOX.y, BOX.z].forEach((size, k) => expect(Math.abs(here[k] - eye[k])).toBeLessThanOrEqual(size / 2));
      if (Math.hypot(...here.map((value, k) => value - there[k])) > 1e-6) jumps++;
    }
    expect(jumps).toBeLessThan(20);
  });
  it("lets snow sink slowly, without flying off to the side after an hour", () => {
    for (const time of [10, 3590]) for (let i = 0; i < 300; i++) {
      const from = dropAt(seed(i), time, [0, 760, 0], [0, 0], true), to = dropAt(seed(i), time + 0.01, [0, 760, 0], [0, 0], true);
      if (Math.abs(from[1] - to[1]) > 1 || Math.abs(from[0] - to[0]) > 1 || Math.abs(from[2] - to[2]) > 1) continue;
      expect((from[1] - to[1]) / 0.01).toBeLessThan(2);
      expect(Math.hypot(from[0] - to[0], from[2] - to[2]) / 0.01).toBeLessThan(1);
    }
  });
});
