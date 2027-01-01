import { describe, expect, it } from "vitest";
import { planArc, type Pose } from "./arc";

const street: Pose = { x: 0, y: 701.9, z: 0, yaw: 3.05, pitch: 0 }, sky: Pose = { x: 60, y: 790, z: 40, yaw: -2.97, pitch: -0.6 }, far: Pose = { x: 1400, y: 900, z: -300, yaw: 0, pitch: -0.7 };
/** Houses of 14 m on both sides of a street 8 m wide. */
const lowest = (x: number, z: number): number => (Math.abs(x) > 4 && Math.abs(z) < 300 && x < 1000 ? 714 : 700);
const turn = (by: number): number => Math.abs(Math.atan2(Math.sin(by), Math.cos(by)));

describe("the way from the street to the air and back", () => {
  it.each([["up", street, sky], ["down", sky, street], ["far down", far, street]] as const)("%s: stays above roofs, moves softly and turns the short way", (_, from, to) => {
    const arc = planArc(from, to, lowest, false), at = Array.from({ length: 301 }, (_, i) => arc.at(i / 300));
    expect(at[0]).toEqual(from);
    expect(at[300]).toEqual(to);
    expect(arc.seconds).toBeGreaterThanOrEqual(1.2);
    expect(arc.seconds).toBeLessThanOrEqual(4);
    for (const { x, y, z } of at) expect(y - lowest(x, z)).toBeGreaterThan(1.5);
    const steps = at.slice(1).map((pose, i) => Math.hypot(pose.x - at[i].x, pose.y - at[i].y, pose.z - at[i].z)), most = Math.max(...steps);
    expect(Math.max(steps[0], steps[299])).toBeLessThan(most * 0.12);
    expect(at.slice(1).reduce((sum, pose, i) => sum + turn(pose.yaw - at[i].yaw), 0)).toBeLessThan(turn(to.yaw - from.yaw) + 0.02);
  });
  it("steps around a tower right beside the street by climbing first", () => {
    const tower = (x: number, z: number): number => (x > 3 && x < 30 && Math.abs(z) < 30 ? 760 : 700), up = planArc(street, { ...sky, y: 775 }, tower, false);
    for (let i = 0; i <= 300; i++) { const { x, y, z } = up.at(i / 300); expect(y).toBeGreaterThan(tower(x, z)); }
  });
  it("is there at once for somebody who asked for less motion", () => {
    const arc = planArc(street, sky, lowest, true);
    expect(arc.seconds).toBe(0);
    expect(arc.at(0)).toEqual(sky);
  });
});
