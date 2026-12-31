import { describe, expect, it } from "vitest";
import { densest } from "../app/shelterLayer";
import raw from "../../public/data/shelters.json";
import { SHELTER_COUNT } from "../ui/shelterCard";
import { groupPins, type Spot } from "./pinGroups";
import { readShelters, shelterFacts, type Shelter } from "./shelters";

const { source } = raw, one = raw.shelters[0];
const text = (shelter: Shelter): string => shelterFacts(shelter).map(({ label, value }) => `${label}: ${value}`).join("|");

describe("the file of the shelters", () => {
  const file = readShelters(raw);

  it("has as many as the button says, all inside the centre, each with its own number", () => {
    expect(file.shelters).toHaveLength(SHELTER_COUNT);
    expect(new Set(file.shelters.map(({ id }) => id)).size).toBe(SHELTER_COUNT);
    for (const { x, z } of file.shelters) expect(x > -1297 && x < 1303 && z > -1214 && z < 1226).toBe(true);
    expect(file.credit).toBe("מקלטים: עיריית ירושלים, יוני 2025, ODbL");
  });

  it("shows what is missing as missing, never as 0 or as not accessible", () => {
    const [bare] = readShelters({ source, shelters: [{ ...one, kind: null, neighbourhood: null, people: null, areaM2: null, accessible: null, address: "יואל 16" }] }).shelters;
    expect(text(bare)).toBe("סוג: לא צוין|כתובת: יואל 16|מקום ל: לא צוין|שטח: לא צוין|נגישות: לא ידוע");
    const [full] = readShelters({ source, shelters: [{ ...one, kind: "shelter", neighbourhood: "בוכרים", people: 1200, areaM2: 250, accessible: true, address: "ישא ברכה 23" }] }).shelters;
    expect(text(full)).toBe("סוג: מקלט|כתובת: ישא ברכה 23, בוכרים|מקום ל: 1,200 איש|שטח: 250 מ״ר|נגישות: נגיש");
  });

  it("refuses a file that is broken or is not the real data", () => {
    for (const bad of [null, [], {}, { source }, { source: { ...source, isDemo: true }, shelters: [] }, { source: { ...source, url: "javascript:alert(1)" }, shelters: [] }]) expect(() => readShelters(bad)).toThrow();
    for (const over of [{ x: "5822" }, { z: NaN }, { id: "" }, { kind: "bunker" }, { people: 0 }, { areaM2: 0 }, { accessible: false }, { address: "" }]) expect(() => readShelters({ source, shelters: [{ ...one, ...over }] })).toThrow();
    expect(() => readShelters({ source, shelters: [one, one] })).toThrow();
  });
});

describe("pins that are close together", () => {
  let seed = 11;
  const random = (): number => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const spots = Array.from({ length: 55 }, (): Spot | null => (random() < 0.15 ? null : { x: random() * 360, y: random() * 640 })), groups = groupPins(spots, 44);

  it("puts every pin on the screen in exactly one group", () => {
    expect(groups.flatMap(({ members }) => members).sort((a, b) => a - b)).toEqual(spots.flatMap((spot, i) => (spot ? [i] : [])));
  });

  it("leaves room for a finger between any two", () => {
    groups.forEach((a, i) => groups.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(43.99)));
  });

  it("does not regroup when the map only moves", () => {
    const names = (all: typeof groups): string => all.map(({ members }) => [...members].sort((a, b) => a - b).join("+")).sort().join(" ");
    expect(names(groupPins(spots.map((spot) => spot && { x: spot.x + 37.3, y: spot.y - 12.9 }), 44))).toBe(names(groups));
  });
});

describe("a screen that cannot show all of them", () => {
  it("shows the box with the most shelters", () => {
    const { shelters } = readShelters(raw), half = { x: 250, z: 350 }, box = densest(shelters, half);
    const span = (axis: "x" | "z"): number => Math.max(...box.map((one) => one[axis])) - Math.min(...box.map((one) => one[axis]));
    expect(span("x")).toBeLessThanOrEqual(500);
    expect(span("z")).toBeLessThanOrEqual(700);
    expect(box.length).toBeGreaterThanOrEqual(16);
    expect(densest([], half)).toEqual([]);
  });
});
