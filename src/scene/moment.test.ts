import { ShaderChunk } from "three";
import { describe, expect, it } from "vitest";
import { HAZE, hazeAt, useHaze } from "./haze";
import { moodOf } from "./light";
import { momentOf, readChoice, shownHour, sunHours } from "./moment";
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

  it("shows any hour of today in Jerusalem, in summer and in winter, and never moves with the time of the choice", () => {
    for (const day of ["2026-12-31", "2027-07-01"]) for (const hour of [0, 4.25, 9.5, 12, 16.75, 18.25, 23.75]) {
      const early = momentOf(hour, Date.parse(`${day}T00:30Z`)), late = momentOf(hour, Date.parse(`${day}T19:45Z`));
      expect(early.clock).toBe(hour);
      expect(late.clock).toBe(hour);
      expect(Math.abs(early.from[0] - late.from[0])).toBeLessThan(0.5);
    }
    expect(momentOf(12, Date.parse("2026-12-31T22:30Z")).mix.day).toBe(1);
    expect(momentOf(24, Date.parse("2026-12-31T10:00Z"))).toMatchObject({ clock: 0, mix: { night: 1 } });
  });
  it("also knows the days when the clocks change in Israel", () => {
    for (const day of ["2027-03-26", "2027-10-31"]) for (const now of ["T00:30Z", "T10:00Z", "T20:30Z"]) for (const hour of [0, 1, 4, 12, 18, 23.75, 24]) {
      const ms = Date.parse(day + now), moment = momentOf(hour, ms);
      expect(moment.clock, `${day}${now} ${hour}`).toBe(hour % 24);
    }
    // Before the change of that night, looking ahead to the evening: the sun is still up at 18:00 summer time.
    const ahead = momentOf(18, Date.parse("2027-03-25T22:30Z"));
    expect(ahead.from[0]).toBeCloseTo(266, 0);
    expect(ahead.mix.day).toBeGreaterThan(0.95);
  });
  it("stands on the bar where the light is", () => {
    const sun = sunHours(Date.parse("2026-12-31T10:30Z"));
    expect(sun.clock).toBe(12.5);
    expect(sun.rise).toBeCloseTo(6 + 37 / 60, 1);
    expect(sun.set).toBeCloseTo(16 + 45 / 60, 1);
    expect([shownHour("now", sun), shownHour("day", sun), shownHour("sunset", sun), shownHour("night", sun), shownHour(18.25, sun)]).toEqual([12.5, 13, sun.set, 20, 18.25]);
  });
  it("reads only what it wrote", () => {
    for (const choice of ["now", "day", "sunset", "night", 0, 0.25, 9.5, 18.75, 24]) expect(readChoice(String(choice))).toBe(choice);
    for (const text of ["", "noon", "-1", "24.25", "25", "1e1", "9.3", " 9", "NaN", "9.50"]) expect(readChoice(text), text).toBeNull();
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
