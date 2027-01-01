import { describe, expect, it } from "vitest";
import ages from "../../public/data/ages.json";
import immigrants from "../../public/data/immigrants.json";
import oldAges from "../../public/data/old-city/ages.json";
import oldImmigrants from "../../public/data/old-city/immigrants.json";
import { createAreaLayer } from "../app/areaLayer";
import { AREA_LOOK } from "../ui/areaCard";
import { areaAt, paintAreas, readAreas, stepOf, STEPS, type Painter } from "./areas";

const sets = { ages: readAreas("ages", [ages, oldAges]), immigrants: readAreas("immigrants", [immigrants, oldImmigrants]) };
const box = (x: number, z: number): number[] => [x, z, x + 1000, z, x + 1000, z + 1000, x, z + 1000];

describe("the real numbers by area", () => {
  it("are marked as real, name both sources and carry the years that the panel shows", () => {
    for (const layer of ["ages", "immigrants"] as const) {
      const set = sets[layer];
      expect(set.asOf).toBe(AREA_LOOK[layer].year);
      expect(set.credits.map(({ text }) => text.split(" · ")[0])).toEqual(["הלשכה המרכזית לסטטיסטיקה", "מערך הדיגיטל הלאומי"]);
      for (const { url } of set.credits) expect(url).toMatch(/^https:\/\//);
      expect(AREA_LOOK[layer].steps).toHaveLength(STEPS[layer].length + 1);
    }
    expect(() => readAreas("ages", [{ ...ages, source: { ...ages.source, isDemo: true } }])).toThrow();
  });

  it("hold each area once, with a name and with the parts of both files", () => {
    for (const [set, files] of [[sets.ages, [ages, oldAges]], [sets.immigrants, [immigrants, oldImmigrants]]] as const) {
      const raw = files.flatMap((file) => file.areas as readonly { id: string; rings: number[][] }[]);
      expect(set.areas).toHaveLength(new Set(raw.map(({ id }) => id)).size);
      expect(set.areas.reduce((sum, { rings }) => sum + rings.length, 0)).toBe(raw.reduce((sum, { rings }) => sum + rings.length, 0));
      for (const { name } of set.areas) expect(name.length).toBeGreaterThan(2);
    }
  });

  it("have shares that follow from the counts", () => {
    for (const { ages: six, childrenPct, residents } of sets.ages.areas) {
      if (!six || residents === null || childrenPct === null) continue;
      const all = six.reduce((a, b) => a + b, 0);
      expect(Math.abs(all - residents)).toBeLessThanOrEqual(3);
      expect(childrenPct).toBeCloseTo(((six[0] + six[1] + six[2]) / all) * 100, 0);
    }
  });

  it("keep what is missing apart from zero", () => {
    const empty = sets.immigrants.areas.filter((area) => area.since2002Pct === null);
    expect(empty.length).toBeGreaterThan(0);
    for (const area of empty) expect(stepOf("immigrants", area)).toBeNull();
  });
});

describe("painting and finding", () => {
  const file = { source: ages.source, namesSource: ages.namesSource, areas: [{ id: "1", name: "one", childrenPct: 14.9, rings: [box(0, 0), box(900, 0)] }, { id: "2", name: "two", childrenPct: null, rings: [box(3000, 0)] }] };
  const set = readAreas("ages", [file]);

  it("finds the area under a spot, in metres", () => {
    expect([areaAt(set, 50, 50)?.id, areaAt(set, 95, 50)?.id, areaAt(set, 350, 50)?.id, areaAt(set, 250, 50)]).toEqual(["1", "1", "2", null]);
  });

  it("has no border where the map was cut in two, and keeps all the others", () => {
    const twice = (id: string, rings: number[][]) => ({ id, name: id, childrenPct: 20, rings });
    const west = { ...file, areas: [twice("a", [box(0, 0)]), twice("b", [box(0, 1000)])] };
    const east = { ...file, areas: [twice("a", [[1000, 400, 2000, 400, 2000, 1500, 1000, 1500]])] };
    const [a, b] = readAreas("ages", [west, east]).areas, on = (lines: readonly (readonly number[])[]): number[][] => lines.flatMap((line) => line.flatMap((_, i) => (i % 2 === 0 && i + 3 < line.length && line[i] === 100 && line[i + 2] === 100 ? [[line[i + 1], line[i + 3]].sort((p, q) => p - q)] : [])));
    expect(on(a.borders)).toEqual([[0, 40], [100, 150]]);
    expect(on(b.borders)).toEqual([[100, 200]]);
    const length = (lines: readonly (readonly number[])[]): number => lines.reduce((sum, line) => sum + line.reduce((way, _, i) => (i % 2 === 0 && i >= 2 ? way + Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]) : way), 0), 0);
    expect(length(a.borders)).toBeCloseTo(400 - 60 + 420 - 60, 5);
    expect(length(b.borders)).toBeCloseTo(400, 5);
  });

  it("fills every part by itself and draws the borders last", () => {
    const log: unknown[] = [];
    const pen: Painter = { fillStyle: "", strokeStyle: "", lineWidth: 0, beginPath: () => undefined, moveTo: () => undefined, lineTo: () => undefined, closePath: () => undefined, fill() { log.push(this.fillStyle); }, stroke() { log.push("line"); } };
    paintAreas(set, pen, (x, z) => [x, z], { steps: ["a", "b", "c", "d", "e"], none: "grey", line: "white", lineWidth: 1 });
    expect(log).toEqual(["a", "a", "grey", "line", "line", "line"]);
  });
});

describe("the switches of the areas", () => {
  const start = (answers: (unknown[] | Error)[]) => {
    const seen: string[] = [];
    let downloads = 0;
    const layer = createAreaLayer({
      load: async () => { downloads++; const answer = answers.shift() ?? [ages]; if (answer instanceof Error) throw answer; return answer; },
      onState: () => { seen.push(`${layer.layer ?? "none"} ${layer.state}`); }, onChoice: () => undefined,
    });
    return { layer, seen, downloads: () => downloads };
  };
  const settle = (): Promise<void> => new Promise((done) => { setTimeout(done, 5); });

  it("downloads once, and off and on again needs nothing new", async () => {
    const { layer, seen, downloads } = start([]);
    layer.press("ages");
    expect(layer.set).toBeNull();
    await settle();
    layer.press("ages");
    expect([layer.layer, layer.set]).toEqual([null, null]);
    layer.press("ages");
    expect(layer.set?.layer).toBe("ages");
    layer.press("immigrants");
    // The old one stays on the ground until the new one is here.
    expect([layer.state, layer.set?.layer]).toEqual(["loading", "ages"]);
    expect([seen, downloads()]).toEqual([["ages loading", "ages on", "none off", "ages on", "immigrants loading"], 2]);
  });

  it("shows the one that was pressed last, whichever arrives first", async () => {
    const { layer } = start([[ages], [immigrants]]);
    layer.press("ages");
    layer.press("immigrants");
    await settle();
    expect([layer.layer, layer.set?.layer]).toEqual(["immigrants", "immigrants"]);
  });

  it("never leaves a card of one layer over the colours of another", async () => {
    const { layer } = start([[ages], [immigrants], new Error("no network")]), quiet = console.error;
    layer.press("ages");
    await settle();
    layer.press("immigrants");
    layer.choose(0, 0);
    const id = layer.chosen?.id;
    expect(layer.chosen?.ages).not.toBeNull();
    await settle();
    expect([layer.chosen?.id, layer.chosen?.ages]).toEqual([id, null]);

    const failing = start([[ages], new Error("no network")]).layer;
    failing.press("ages");
    await settle();
    failing.press("immigrants");
    failing.choose(0, 0);
    console.error = () => undefined;
    await settle();
    console.error = quiet;
    expect([failing.state, failing.chosen, failing.set]).toEqual(["failed", null, null]);
  });

  it("says that it failed and tries again on the next press", async () => {
    const { layer } = start([new Error("no network")]), quiet = console.error;
    console.error = () => undefined;
    layer.press("ages");
    await settle();
    console.error = quiet;
    expect([layer.state, layer.set]).toEqual(["failed", null]);
    layer.press("ages");
    await settle();
    expect(layer.state).toBe("on");
    expect(layer.choose(0, 0)).toBe(true);
    layer.off();
    expect([layer.chosen, layer.state]).toEqual([null, "off"]);
  });
});
