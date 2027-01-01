import { describe, expect, it } from "vitest";
import { placeAt, reachOf } from "./miniMap";

describe("the small round map", () => {
  it("shows the next streets while walking, and more the higher one flies", () => {
    expect(reachOf({ distance: 900, isWalking: true })).toBe(220);
    expect(reachOf({ distance: 40, isWalking: false })).toBe(220);
    expect(reachOf({ distance: 1000, isWalking: false })).toBe(900);
    expect(reachOf({ distance: 5000, isWalking: false })).toBe(1600);
  });

  it("knows the place under a press, and nothing outside the circle", () => {
    expect(placeAt(74, 74, 148, { x: 10, z: 20 }, 220)).toEqual({ x: 10, z: 20 });
    const east = placeAt(74 + 35, 74, 148, { x: 0, z: 0 }, 220);
    expect(east?.x).toBeCloseTo(110);
    expect(east?.z).toBe(0);
    expect(placeAt(74, 4, 148, { x: 0, z: 0 }, 220)?.z).toBeCloseTo(-220);
    expect(placeAt(3, 3, 148, { x: 0, z: 0 }, 220)).toBeNull();
  });
});
