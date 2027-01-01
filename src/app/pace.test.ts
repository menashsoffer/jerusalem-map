import { describe, expect, it } from "vitest";
import { createPace } from "./pace";

/** Draws for some seconds on a device that needs `costMs` for a full picture, and a fixed part of that for a less sharp one. */
function run(pace: ReturnType<typeof createPace>, costMs: (scale: number, detail: number) => number, seconds: number, start = 0): { now: number; changes: number } {
  let now = start, changes = 0;
  while (now < start + seconds * 1000) {
    const took = costMs(pace.scale, pace.detail);
    now += took;
    if (pace.frame(took, now, false)) changes++;
  }
  return { now, changes };
}

describe("the pace of a device", () => {
  it("leaves a fast device alone, also when a picture is late now and then", () => {
    const pace = createPace(34);
    let now = 0;
    for (let i = 0; i < 2000; i++) { const took = i % 9 === 0 ? 50 : 16.7; now += took; expect(pace.frame(took, now, false)).toBe(false); }
  });

  it("gives up sharpness first, never below the lowest, and details only then", () => {
    const pace = createPace(34, 0.66);
    run(pace, () => 60, 2);
    expect(pace).toMatchObject({ detail: 2 });
    expect(pace.scale).toBeLessThan(1);
    run(pace, () => 60, 20, 2000);
    expect([pace.scale, pace.detail]).toEqual([0.66, 0]);
  });

  it("goes straight to the details where sharpness cannot go down", () => {
    const pace = createPace(34, 1);
    run(pace, () => 60, 3);
    expect(pace.scale).toBe(1);
    expect(pace.detail).toBeLessThan(2);
  });

  it("becomes sharp again once the hard part is over, and does not swing to and fro", () => {
    const pace = createPace(34), { now } = run(pace, () => 60, 30);
    run(pace, () => 16.7, 60, now);
    expect([pace.scale, pace.detail]).toEqual([1, 2]);
    // A device that only just cannot: it tries to go up at most once in three minutes.
    const other = createPace(34), settled = run(other, (scale) => (scale > 0.75 ? 45 : 25), 30);
    expect(run(other, (scale) => (scale > 0.75 ? 45 : 25), 170, settled.now).changes).toBeLessThanOrEqual(4);
  });

  it("is as sharp as ever some minutes after a heavy moment, whenever that came", () => {
    for (let pause = 1; pause <= 25; pause++) {
      const pace = createPace(34);
      let { now } = run(pace, () => 60, 20);
      ({ now } = run(pace, () => 16.7, pause, now));
      ({ now } = run(pace, () => 60, 3, now));
      run(pace, () => 16.7, 300, now);
      expect([pause, pace.scale, pace.detail]).toEqual([pause, 1, 2]);
    }
  });

  it("does not count pictures that build a new part of the city", () => {
    const pace = createPace(34);
    for (let i = 0; i < 200; i++) expect(pace.frame(120, i * 120, true)).toBe(false);
  });
});
