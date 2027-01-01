import { ShaderChunk } from "three";
import { describe, expect, it } from "vitest";
import { HAZE, hazeAt, useHaze } from "./haze";
import { moodOf } from "./light";
import { momentOf } from "./moment";
import { isLit, litShare } from "./windowLight";

const at = (text: string): ReturnType<typeof momentOf> => momentOf("now", Date.parse(text));

describe("the light of a moment", () => {
  it("is the real one over Jerusalem, whatever the clock of the device says", () => {
    // 31 December: the sun rises at 6:37 and sets at 16:45, two hours before UTC.
    expect(at("2026-12-31T10:00Z").mix.day).toBe(1);
    expect(at("2026-12-31T22:00Z").mix.night).toBe(1);
    expect(at("2026-12-31T14:45Z").mix.sunset).toBeGreaterThan(0.75);
    expect(at("2026-12-31T10:30Z").clock).toBe(12.5);
    expect(at("2027-07-01T10:30Z").clock).toBe(13.5);
    expect(at("2026-12-31T22:15Z").clock).toBe(0.25);
  });

  it("comes from the east in the morning, from the south at noon and from the west in the evening", () => {
    expect(at("2027-03-20T05:00Z").from[0]).toBeLessThan(120);
    expect(Math.abs(at("2027-03-20T09:45Z").from[0] - 180)).toBeLessThan(10);
    expect(at("2027-03-20T15:00Z").from[0]).toBeGreaterThan(240);
  });

  it("never jumps: the direct light is gone when the sun gives way to the moon", () => {
    const start = Date.parse("2026-12-31T00:00Z");
    let last = momentOf("now", start);
    for (let minute = 1; minute < 1440; minute++) {
      const next = momentOf("now", start + minute * 60_000), strength = (one: typeof last): number => moodOf(one).sunPower * one.direct;
      const turned = Math.abs(next.from[0] - last.from[0]) > 2 || Math.abs(next.from[1] - last.from[1]) > 2;
      if (turned) expect(Math.max(strength(last), strength(next))).toBeLessThan(0.2);
      expect(Math.abs(strength(next) - strength(last))).toBeLessThan(0.25);
      expect(Math.abs(moodOf(next).exposure - moodOf(last).exposure)).toBeLessThan(0.02);
      last = next;
    }
  });

  it("lets the sun sink and the moon rise in the sky without a jump", () => {
    for (const day of ["2026-12-31", "2027-06-21"]) {
      let last = momentOf("now", Date.parse(`${day}T00:00Z`));
      for (let minute = 1; minute < 1440; minute++) {
        const next = momentOf("now", Date.parse(`${day}T00:00Z`) + minute * 60_000);
        // Azimuth runs fast when the sun is high, so only its place near the horizon counts.
        const turned = Math.abs(next.disc.from[1] - last.disc.from[1]) > 2;
        if (turned) expect(Math.max(last.disc.share, next.disc.share)).toBeLessThan(0.06);
        expect(Math.abs(next.disc.share - last.disc.share)).toBeLessThan(0.06);
        last = next;
      }
    }
    // Ten minutes after sunset the glow is still in the west.
    expect(at("2026-12-31T14:55Z").disc.from[0]).toBeGreaterThan(235);
    expect(at("2026-12-31T14:55Z").disc.share).toBeGreaterThan(0.5);
  });

  it("keeps the three lights that were painted by hand as they are", () => {
    const day = moodOf(momentOf("day", 0));
    expect([day.sunColour, day.zenith, day.sunPower, day.exposure, day.night, day.haze]).toEqual(["#fff1d9", "#3377c8", 3.9, 0.78, 0, HAZE.day.colour]);
    expect(moodOf(momentOf("night", 0))).toMatchObject({ zenith: "#070d1d", ambient: 1.15, stars: 1, night: 1 });
  });
});

describe("haze", () => {
  it("grows with distance, and hardly covers a data layer", () => {
    expect(hazeAt(150, 762, 765, "day", false)).toBeLessThan(0.03);
    expect(hazeAt(4000, 762, 765, "day", false)).toBeGreaterThan(0.4);
    expect(hazeAt(4000, 762, 765, "day", true)).toBe(0.1);
  });

  it("takes the place of the fog of three.js", () => {
    useHaze(5200);
    expect(ShaderChunk.fog_fragment).toContain("hazeAt(vFogDepth");
    expect(ShaderChunk.fog_vertex).toContain("vFogLevel =");
  });
});

describe("windows", () => {
  it("are mostly lit in the evening and mostly dark late at night", () => {
    expect(litShare("home", 20)).toBeGreaterThan(0.5);
    expect(litShare("home", 2.5)).toBeLessThan(0.12);
    // Whoever is awake at midnight was awake at nine.
    for (let seed = 0; seed < 1; seed += 0.01) if (isLit(seed, "home", 24)) expect(isLit(seed, "home", 21)).toBe(true);
  });
});
