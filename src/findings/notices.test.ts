import { describe, expect, it } from "vitest";
import { findNotices, type Fact, type Topic } from "./notices";

let count = 0;
const fact = (topic: Topic, x: number, z: number, amount: number): Fact => ({ id: `${topic}-${String(count++).padStart(4, "0")}`, topic, x, z, amount, source: "demo", asOf: "2026-12-31" });
const spread = Array.from({ length: 200 }, (_, i) => fact("calls", 3000 + (i % 20) * 150, Math.floor(i / 20) * 300, 1));

describe("findNotices", () => {
  it("adds up calls, not buildings, and names every building they came from", () => {
    const calls = Array.from({ length: 15 }, (_, i) => fact("calls", i * 5, 0, 4)), [notice, ...rest] = findNotices([...spread, ...calls, fact("not-cleaned", 0, 0, 96)]);
    expect(rest).toEqual([]);
    expect(notice.text).toBe("60 פניות סביב רחוב שלא נוקה 96 שעות.");
    expect(notice.evidence).toHaveLength(16);
  });
  it("says nothing about one source alone", () => {
    expect(findNotices([...spread, ...Array.from({ length: 15 }, (_, i) => fact("calls", i * 5, 0, 4))])).toEqual([]);
    expect(findNotices([fact("not-cleaned", 0, 0, 200)])).toEqual([]);
    expect(findNotices([fact("contradiction", 0, 0, 1), fact("contradiction", 10, 0, 1)])).toEqual([]);
  });
  it("puts the longest wait first, also beyond five days and in any order", () => {
    const pairs = [125, 300, 90].map((hours, i) => [fact("children", i * 900, 0, 20), fact("not-cleaned", i * 900 + 5, 0, hours)]), want = [300, 125, 90].map((hours) => `גן ילדים ליד רחוב שלא נוקה ${hours} שעות.`);
    expect(findNotices(pairs.flat()).map(({ text }) => text)).toEqual(want);
    expect(findNotices(pairs.reverse().flat()).map(({ text }) => text)).toEqual(want);
  });
  it("gives one notice for one kindergarten between two streets", () => {
    const found = findNotices([fact("children", 0, 0, 20), fact("not-cleaned", 5, 0, 80), fact("not-cleaned", -40, 30, 100)]);
    expect(found.map(({ text }) => text)).toEqual(["גן ילדים ליד רחוב שלא נוקה 100 שעות."]);
  });
  it("finds the fullest place, wherever the first fact happens to stand", () => {
    // The first of them stands at the edge and sees only half.
    const row = [0, 100, 110, 120, 130, 140, 200, 210].map((x) => fact("contradiction", x, 0, 1)), [notice] = findNotices(row);
    expect(notice.text).toBe("8 סתירות באותו מקום.");
    expect(notice.x).toBe(100);
  });
  it("never says that one thing caused the other", () => {
    const all = findNotices([fact("children", 0, 0, 20), fact("not-cleaned", 5, 0, 80), ...[0, 1, 2].map((i) => fact("contradiction", 500 + i * 10, 0, 1))]);
    expect(all).toHaveLength(2);
    for (const { text } of all) expect(text).not.toMatch(/בגלל|גרם|לכן|עקב|בשל|אשם/);
  });
});
