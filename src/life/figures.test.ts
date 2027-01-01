import { expect, it } from "vitest";
import { Vector3 } from "three";
import { personModel } from "../scene/models";
import { PEOPLE, type PersonKind } from "../scene/people";
import { canRide, figureOf } from "./figures";

const KINDS = Object.keys(PEOPLE) as PersonKind[];
const EVERYONE = Array.from({ length: 1000 }, (_, style) => style);

it("gives every figure its share of the people", () => {
  const count = (figure: string): number => EVERYONE.filter((style) => figureOf(style) === figure).length;
  expect(KINDS.reduce((sum, kind) => sum + PEOPLE[kind].share, 0)).toBeCloseTo(1);
  for (const kind of KINDS) expect(Math.abs(count(kind) - PEOPLE[kind].share * 600), kind).toBeLessThan(2);
  expect(Math.abs(count("trousers") - 200)).toBeLessThan(2);
  expect(Math.abs(count("dress") - 200)).toBeLessThan(2);
});

it("keeps cats and prams out of the buses", () => {
  expect(new Set(EVERYONE.filter((style) => !canRide(style)).map(figureOf))).toEqual(new Set(["cat", "stroller"]));
});

it("lets legs swing from the hip, with the shoe on the foot, and nothing else", () => {
  for (const kind of ["trousers", "dress", ...KINDS] as const) {
    const geometry = personModel(kind), at = geometry.getAttribute("position"), look = geometry.getAttribute("look"), point = new Vector3();
    const swings: { y: number; z: number; far: number }[] = [];
    for (let i = 0; i < at.count; i++) if (look.getW(i) !== 0) { point.fromBufferAttribute(at, i); swings.push({ y: point.y, z: point.z, far: look.getW(i) }); }
    const hip = kind === "cat" ? 0.22 : kind === "child" ? 0.56 : 0.85;
    // The soles go as far as the leg above them, both ways, and the top of a leg stays at the body.
    expect(Math.min(...swings.map(({ y }) => y)), kind).toBeCloseTo(0);
    expect(Math.max(...swings.map(({ y }) => y)), kind).toBeLessThan(hip);
    expect(swings.some(({ far }) => far > 0.05) && swings.some(({ far }) => far < -0.05), kind).toBe(true);
    for (const { y, far } of swings) expect(Math.abs(far), kind).toBeLessThanOrEqual(0.45 * (hip - y) + 1e-6);
  }
});
