import { BoxGeometry, Group, Mesh } from "three";
import { expect, test } from "vitest";
import { findTops } from "./tops";

test("knows a tower that stands on a wide roof, and nothing beside them", () => {
  const house = new Mesh(new BoxGeometry(60, 10, 40)), tower = new Mesh(new BoxGeometry(6, 46, 6)), group = new Group();
  house.position.set(0, 5, 0);
  tower.position.set(20, 23, 0);
  group.add(house, tower);
  group.position.set(1000, 750, -300);
  const topAt = findTops([group]);
  // Over the middle of the roof too, where no corner is.
  for (const [x, z] of [[1000, -300], [985, -310], [1011, -287]]) expect(topAt(x, z)).toBeCloseTo(760);
  expect(topAt(1020, -300)).toBeCloseTo(796);
  expect(topAt(1060, -300)).toBeNull();
});
