import { describe, expect, it } from "vitest";
import { HEAT_CELL_M, heatLayer, listFindings } from "../app/layers";
import { parseCity } from "../data/cityData";
import { createDemoCity } from "../data/demoCity";
import { joinCity } from "../data/joinCity";
import { planLandmarks } from "../landmarks/landmarks";
import { findStories } from "./stories";
import areas from "../../public/data/areas.json?raw";
import base from "../../public/data/base.json?raw";
import buildings from "../../public/data/buildings.json?raw";
import edges from "../../public/data/edges.json?raw";
import lines from "../../public/data/lines.json?raw";
import street from "../../public/data/street.json?raw";
import trees from "../../public/data/trees.json?raw";
const city = parseCity(Object.fromEntries(Object.entries({ base, buildings, lines, areas, edges, street, trees }).map(([name, text]) => [name, JSON.parse(text)])) as Parameters<typeof parseCity>[0]);
const demo = createDemoCity(city), plan = planLandmarks(city), found = listFindings(city, demo);
const isCounted = (index: number): boolean => !plan.cleared.has(index);
const stories = findStories(city, demo, found, isCounted);
const [collection, sanitation, education] = stories;
const digits = (text: string): number => Number(text.replace(/[^0-9]/g, ""));

describe("the demo tour", () => {
  it("has one story of three steps for each department", () => {
    expect(stories.map(({ id, steps }) => [id, steps.length])).toEqual([["collection", 3], ["sanitation", 3], ["education", 3]]);
  });
  it("shows a building that is billed for less than its size, and drives there", () => {
    const { scene, figures } = collection.steps[1], route = collection.steps[2].scene;
    if (scene.kind !== "building" || route.kind !== "route") throw new Error("Wrong scenes");
    const { finding } = found.find(({ index, finding: { rule } }) => index === scene.index && rule === "area-vs-billing") ?? {};
    expect(figures.map(({ value }) => digits(value.replace("מ״ר", "")))).toEqual([finding?.right.value, finding?.left.value]);
    expect(digits(figures[0].value)).toBeGreaterThan(digits(figures[1].value));
    expect(route.stops.has(scene.index)).toBe(true);
    // An invented gap must not stand on a place that people know.
    expect([city.buildings[scene.index].name, plan.replaced.has(scene.index), plan.cleared.has(scene.index)]).toEqual([null, false, false]);
  });
  it("points at streets with many calls that were cleaned four days ago or more", () => {
    const { scene } = sanitation.steps[2], values = heatLayer(city, demo, "hotline", isCounted).grid.cells.map(({ value }) => value ?? 0).filter((value) => value > 0).sort((a, b) => a - b);
    if (scene.kind !== "cleaning") throw new Error("Wrong scene");
    expect(new Set(scene.spots.map(({ text }) => text)).size).toBe(3);
    for (const { text } of scene.spots) city.lines.forEach((line, i) => { if (line.name === text && demo.cleaning[i]) expect(demo.cleaning[i].hoursAgo).toBeGreaterThanOrEqual(96); });
    expect(digits(sanitation.steps[1].figures[0].value.split(" ")[0])).toBeGreaterThan(values[Math.floor(values.length / 2)] * 2);
  });
  it("tells the true number of children and the true distance to the nearest place", () => {
    const { scene, figures } = education.steps[2];
    if (scene.kind !== "heat") throw new Error("Wrong scene");
    const [{ x, z }] = scene.spots, children = city.buildings.reduce((sum, { centre }, index) => sum + (isCounted(index) && Math.abs(centre.x - x) <= HEAT_CELL_M / 2 && Math.abs(centre.z - z) <= HEAT_CELL_M / 2 ? demo.records[index].under6 ?? 0 : 0), 0);
    expect(digits(figures[0].value)).toBe(children);
    expect(Math.abs(digits(figures[1].value) - Math.min(...demo.places.map((place) => Math.hypot(place.x - x, place.z - z))))).toBeLessThanOrEqual(5);
  });
  it("keeps its three stories when the next area has arrived", () => {
    const files = import.meta.glob<string>("../../public/data/old-city/*.json", { query: "?raw", import: "default", eager: true });
    const next = parseCity(Object.fromEntries([...Object.entries(files).map(([path, text]) => [path.replace(/.*\/|\.json/g, ""), JSON.parse(text)]), ["trees", null]]) as Parameters<typeof parseCity>[0], city.treeMeshes);
    const both = joinCity(city, next), all = createDemoCity(both), later = findStories(both, all, listFindings(both, all), isCounted);
    expect(later.map(({ id, steps }) => [id, steps.length])).toEqual(stories.map(({ id, steps }) => [id, steps.length]));
  });
});
