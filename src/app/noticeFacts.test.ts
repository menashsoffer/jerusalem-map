import { describe, expect, it } from "vitest";
import { parseCity } from "../data/cityData";
import { createDemoCity } from "../data/demoCity";
import { findNotices } from "../findings/notices";
import { planLandmarks } from "../landmarks/landmarks";
import { factAbout, fewOfEach, noticeFacts } from "./noticeFacts";
import areas from "../../public/data/areas.json?raw";
import base from "../../public/data/base.json?raw";
import buildings from "../../public/data/buildings.json?raw";
import edges from "../../public/data/edges.json?raw";
import lines from "../../public/data/lines.json?raw";
import street from "../../public/data/street.json?raw";
import trees from "../../public/data/trees.json?raw";

const city = parseCity(Object.fromEntries(Object.entries({ base, buildings, lines, areas, edges, street, trees }).map(([name, text]) => [name, JSON.parse(text)])) as Parameters<typeof parseCity>[0]);
const made = createDemoCity(city), plan = planLandmarks(city), isCounted = (index: number): boolean => !plan.cleared.has(index);
const demo = { ...made, places: made.places.filter(({ building }) => isCounted(building)) };
const facts = noticeFacts(city, demo, isCounted), notices = findNotices(facts, 40);

describe("what the map notices", () => {
  it("gives every fact an id of its own and a real place", () => {
    expect(new Set(facts.map(({ id }) => id)).size).toBe(facts.length);
    expect(facts.every(({ x, z, amount }) => Number.isFinite(x) && Number.isFinite(z) && amount > 0)).toBe(true);
  });
  it("says only what the data says", () => {
    for (const { text, topics, evidence } of notices) {
      const about = evidence.map(factAbout), figures = (text.match(/\d+/g) ?? []).map(Number);
      const calls = about.filter(({ kind }) => kind === "calls").reduce((sum, { index }) => sum + demo.records[index].hotlineCalls, 0);
      const hours = about.filter(({ kind }) => kind === "street").map(({ index }) => demo.cleaning[index]?.hoursAgo);
      if (topics.includes("calls")) expect(figures).toEqual([calls, hours[0]]);
      else if (topics.includes("children")) expect(figures).toEqual(hours);
      else expect(figures).toEqual([about.length]);
    }
  });
  it("leaves out landmarks and buildings without numbers", () => {
    for (const { kind, index } of facts.map(({ id }) => factAbout(id))) {
      if (kind === "calls" || kind === "contradiction") expect(isCounted(index)).toBe(true);
      if (kind === "calls") expect(demo.records[index].residents).not.toBeNull();
    }
  });
  it("speaks of a kindergarten only where there is one", () => {
    for (const { evidence } of notices.filter(({ topics }) => topics.includes("children"))) for (const { kind, index } of evidence.map(factAbout)) if (kind === "place") expect(demo.places[index].kind).toBe("kindergarten");
  });
  it("lists a few of each sort, heaviest first", () => {
    const few = fewOfEach(notices, 5, 2), sorts = few.map(({ topics }) => topics.join("+"));
    expect(few).toHaveLength(5);
    expect(new Set(sorts).size).toBe(3);
    expect(Math.max(...sorts.map((sort) => sorts.filter((other) => other === sort).length))).toBe(2);
    expect(few.every((notice, at) => at === 0 || few[at - 1].weight >= notice.weight)).toBe(true);
  });
});
