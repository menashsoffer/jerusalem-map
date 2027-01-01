import { describe, expect, it } from "vitest";
import type { Pose } from "./arc";
import { createRide, type Moving } from "./ride";

const DEGREE = Math.PI / 180, BEND_M = 12, BEND_FROM = 288;
const turnOf = (by: number): number => Math.abs(Math.atan2(Math.sin(by), Math.cos(by)));
const ground = (x: number): number => 750 + x / 20;
/** Streets 14 m wide between houses of 15 m: along x at z = 0, and from x = 300 along z. */
const isStreet = (x: number, z: number): boolean => Math.abs(z) < 7 || (Math.abs(x - 300) < 7 && z > -7);
const roofAt = (x: number, z: number): number | null => (isStreet(x, z) ? null : ground(x) + 15);
/** Goes east at 10 m/s, turns right around the corner and goes on to the south. */
const busAt = (seconds: number): Moving => {
  const driven = seconds * 10, arc = (BEND_M * Math.PI) / 2, on = (x: number, z: number, turn: number): Moving => ({ x, y: ground(x), z, turn });
  if (driven < BEND_FROM) return on(driven, 0, 0);
  if (driven >= BEND_FROM + arc) return on(300, 12 + driven - BEND_FROM - arc, Math.PI / 2);
  const turn = (driven - BEND_FROM) / BEND_M;
  return on(BEND_FROM + Math.sin(turn) * BEND_M, BEND_M - Math.cos(turn) * BEND_M, turn);
};
const go = (pictures: number, seconds: number, roof = roofAt, from = 0) => {
  const ride = createRide(busAt(from), ground, roof), eyes: Pose[] = [{ ...ride.eye }];
  for (let i = 1; i <= seconds * pictures; i++) {
    expect(ride.step(busAt(from + i / pictures), 1 / pictures)).toBe("on");
    eyes.push({ ...ride.eye });
  }
  return { ride, eyes };
};
const behind = (bus: Moving, eye: Pose): number => (bus.x - eye.x) * Math.cos(bus.turn) + (bus.z - eye.z) * Math.sin(bus.turn);

describe("the ride behind a bus", () => {
  it("stays behind and above it and looks along the street, also after a corner", () => {
    const { eyes } = go(60, 45);
    for (const time of [0, 8, 15, 25, 40]) {
      const eye = eyes[time * 60], bus = busAt(time);
      expect(behind(bus, eye)).toBeGreaterThan(12);
      expect(behind(bus, eye)).toBeLessThan(30);
      expect(Math.abs((bus.x - eye.x) * Math.sin(bus.turn) - (bus.z - eye.z) * Math.cos(bus.turn))).toBeLessThan(2.5);
      expect(turnOf(eye.yaw - bus.turn)).toBeLessThan(6 * DEGREE);
      expect(eye.pitch).toBeLessThan(-3 * DEGREE);
    }
  });
  it("neither jumps nor leaves its height at a corner with a tower behind it", () => {
    const tower = (x: number, z: number): number | null => (isStreet(x, z) ? null : ground(x) + 60), { eyes } = go(60, 45, tower);
    eyes.slice(1).forEach((eye, i) => {
      expect(Math.hypot(eye.x - eyes[i].x, eye.y - eyes[i].y, eye.z - eyes[i].z) * 60).toBeLessThan(14);
      expect(turnOf(eye.yaw - eyes[i].yaw) * 60).toBeLessThan(75 * DEGREE);
      expect(eye.y - ground(eye.x)).toBeGreaterThan(8);
      expect(eye.y - ground(eye.x)).toBeLessThan(12);
      expect(tower(eye.x, eye.z)).toBeNull();
    });
  });
  it("begins nearer where a house stands right behind the bus", () => {
    const tower = (x: number, z: number): number | null => (isStreet(x, z) ? null : ground(x) + 60), { eyes } = go(60, 0, tower, 31.1);
    expect(tower(eyes[0].x, eyes[0].z)).toBeNull();
    expect(Math.hypot(eyes[0].x - busAt(31.1).x, eyes[0].z - busAt(31.1).z)).toBeGreaterThan(7);
  });
  it("is at the same place on a slow phone and on a fast screen", () => {
    const ends = [10, 30, 60, 120].map((pictures) => go(pictures, 20).ride.eye);
    for (const { x, y, z } of ends) expect(Math.hypot(x - ends[2].x, y - ends[2].y, z - ends[2].z)).toBeLessThan(2.5);
  });
  it("waits behind a bus that stands, also when it stood from the start", () => {
    const { ride } = go(60, 20), still = createRide(busAt(20), ground, roofAt);
    for (let i = 0; i < 1800; i++) { ride.step(busAt(20), 1 / 60); still.step(busAt(20), 1 / 60); }
    for (const { eye } of [ride, still]) expect(behind(busAt(20), eye)).toBeCloseTo(20, 0);
  });
  it("waits for a bus that is missing for a moment, and is over when it stays away", () => {
    const { ride } = go(60, 15), { x, z } = ride.eye;
    for (let i = 0; i < 120; i++) expect(ride.step(null, 1 / 60)).toBe("on");
    expect(ride.step(busAt(17), 1 / 60)).toBe("on");
    expect(Math.hypot(ride.eye.x - x, ride.eye.z - z)).toBeLessThan(3);
    let state = "";
    for (let i = 0; i < 200; i++) state = ride.step(null, 1 / 60);
    expect(state).toBe("over");
  });
  it("keeps a slow bus in the picture after a corner", () => {
    const ride = createRide(busAt(20), ground, roofAt);
    for (let i = 1; i <= 60 * 120; i++) {
      const bus = busAt(20 + i / 600);
      expect(ride.step(bus, 1 / 60)).toBe("on");
      expect(turnOf(Math.atan2(bus.z - ride.eye.z, bus.x - ride.eye.x) - ride.eye.yaw)).toBeLessThan(15 * DEGREE);
    }
  });
  it("goes round to the back of a bus that turned back", () => {
    const { ride } = go(60, 10), states = new Set<string>();
    for (let i = 1; i <= 600; i++) states.add(ride.step({ x: 100 - i / 12, y: ground(100 - i / 12), z: 2, turn: Math.PI }, 1 / 60));
    expect([...states]).toEqual(["on", "leap"]);
    expect(behind({ x: 50, y: 0, z: 2, turn: Math.PI }, ride.eye)).toBeGreaterThan(12);
  });
  it.each([150, -150, 12, -12])("says so when a new report moves the bus by %i m, and waits behind it there", (by) => {
    const { ride } = go(60, 15), bus = { ...busAt(15), x: 150 + by, y: ground(150 + by) };
    expect(ride.step(bus, 1 / 60)).toBe("leap");
    expect(behind(bus, ride.eye)).toBeCloseTo(20);
  });
});
