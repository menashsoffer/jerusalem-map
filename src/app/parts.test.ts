import { describe, expect, it } from "vitest";
import { createParts, type Part } from "./parts";

const flush = async (): Promise<void> => { for (let i = 0; i < 20; i++) await Promise.resolve(); await new Promise((done) => setTimeout(done, 0)); };
const setUp = () => {
  const log: string[] = [], open = new Map<string, { done(): void; fail(): void }>(), parts = createParts();
  const add = (id: string, more: Partial<Part> = {}): void => parts.add({
    id, build: () => { log.push(`build ${id}`); return new Promise<void>((done, fail) => open.set(id, { done, fail: () => fail(new Error(id)) })); },
    show: () => { log.push(`show ${id}`); }, hide: () => { log.push(`hide ${id}`); }, ...more,
  });
  const finish = async (id: string, isFine = true): Promise<void> => { const job = open.get(id); open.delete(id); if (isFine) job?.done(); else job?.fail(); await flush(); };
  return { log, parts, add, finish };
};

describe("the switches of the map", () => {
  it("builds nothing before it is asked for, and what a part needs first", async () => {
    const { log, parts, add, finish } = setUp();
    add("riders", { needs: ["people", "traffic"] });
    add("people");
    add("traffic");
    await flush();
    expect(log).toEqual([]);
    void parts.set("riders", true);
    expect(["riders", "people", "traffic"].map(parts.state)).toEqual(["loading", "loading", "loading"]);
    for (const id of ["people", "traffic", "riders"]) { await flush(); await finish(id); }
    expect(log.filter((line) => line.startsWith("build"))).toEqual(["build people", "build traffic", "build riders"]);
    void parts.set("traffic", false);
    expect(["riders", "people", "traffic"].map(parts.state)).toEqual(["off", "on", "off"]);
  });

  it("never shows what was switched off while it was being built, and builds it once when it is switched on again", async () => {
    const { log, parts, add, finish } = setUp();
    add("people");
    void parts.set("people", true);
    await flush();
    void parts.set("people", false);
    expect(parts.state("people")).toBe("off");
    void parts.set("people", true);
    await finish("people");
    expect(log).toEqual(["build people", "show people"]);
  });

  it("says which part failed, and tries again when asked", async () => {
    const { log, parts, add, finish } = setUp();
    add("people");
    add("riders", { needs: ["people"] });
    add("bad", { build: () => { throw new Error("at once"); } });
    void parts.set("bad", true);
    void parts.set("riders", true);
    await flush();
    await finish("people", false);
    expect(["bad", "people", "riders"].map(parts.state)).toEqual(["failed", "failed", "failed"]);
    expect(log).toEqual(["build people"]);
    void parts.set("riders", true);
    await flush();
    await finish("people");
    await finish("riders");
    expect(["people", "riders"].map(parts.state)).toEqual(["on", "on"]);
  });

  it("builds again what is thrown away while it is off", async () => {
    const { log, parts, add, finish } = setUp();
    add("people", { isThrownAway: true });
    void parts.set("people", true);
    await flush();
    await finish("people");
    await parts.set("people", false);
    void parts.set("people", true);
    await flush();
    expect(parts.state("people")).toBe("loading");
    await finish("people");
    expect(parts.state("people")).toBe("on");
    // Switched off in the middle, it is not kept either.
    await parts.set("people", false);
    void parts.set("people", true);
    await flush();
    void parts.set("people", false);
    await finish("people");
    void parts.set("people", true);
    await flush();
    expect(log.filter((line) => line === "build people")).toHaveLength(4);
  });

  it("says the truth after any quick presses, and never hangs", async () => {
    const needs: Record<string, string[]> = { people: [], traffic: [], riders: ["people", "traffic"], buses: [] }, ids = Object.keys(needs);
    let seed = 7;
    const next = (below: number): number => { seed = (seed * 48271) % 2147483647; return seed % below; };
    for (let round = 0; round < 60; round++) {
      const parts = createParts(), onMap = new Set<string>(), wanted = new Set<string>();
      for (const id of ids) parts.add({ id, needs: needs[id], isThrownAway: true, build: () => new Promise((done) => { setTimeout(done, next(3)); }), show: () => { onMap.add(id); }, hide: () => { onMap.delete(id); } });
      const press = (id: string, isOn: boolean): void => {
        void parts.set(id, isOn);
        for (const other of isOn ? [id, ...needs[id]] : [id, ...ids.filter((one) => needs[one].includes(id))]) if (isOn) wanted.add(other); else wanted.delete(other);
      };
      for (let i = 0; i < 6; i++) {
        const isOn = next(2) === 0;
        for (const id of next(3) === 0 ? ids : [ids[next(4)]]) press(id, isOn);
        if (next(2) === 0) await new Promise((done) => { setTimeout(done, next(3)); });
      }
      for (let i = 0; i < 50 && ids.some((id) => parts.state(id) === "loading"); i++) await new Promise((done) => { setTimeout(done, 1); });
      expect(ids.map(parts.state)).toEqual(ids.map((id) => (wanted.has(id) ? "on" : "off")));
      expect([...onMap].sort()).toEqual([...wanted].sort());
    }
  });
});
